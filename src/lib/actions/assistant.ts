"use server";

import { formatDate, formatCurrency } from "@/lib/utils";
import { balanceDue } from "@/lib/invoice-rules";
import { takeInvoiceNumber } from "@/lib/invoice-number";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { verifySession, hasRole } from "@/lib/dal";
import { canOpenModule, type ModuleKey } from "@/lib/role-access";
import { tidyAssistantText } from "@/lib/assistant-text";
import { db } from "@/lib/db";
import { getBranchContext, resolveNewRecordBranch } from "@/lib/branches";
import { sendEmailForCompany } from "@/lib/email-for-company";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCompanyPlan, takeAiRequest } from "@/lib/plan-limits";
import { generateAssistantReply } from "@/lib/ai";
import { describeOpenPage } from "@/lib/copilot-page";
import { getBusinessSnapshot, formatSnapshotForPrompt } from "@/lib/business-snapshot";
import { ChatMessageSchema, type ChatMessageFormState } from "@/lib/validation/assistant";
import { TicketStatusValues, TicketPriorityValues } from "@/lib/validation/support";
import { CustomerStatusValues } from "@/lib/validation/ai-actions";

export async function sendChatMessage(
  _state: ChatMessageFormState,
  formData: FormData
): Promise<ChatMessageFormState> {
  const session = await verifySession();
  if (!canOpenModule(session, "assistant")) {
    return { message: "Your role doesn't include the assistant." };
  }

  const validated = ChatMessageSchema.safeParse({
    content: formData.get("content"),
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors };
  }

  // Each message triggers a paid Groq call, so this is a real cost/abuse
  // control, not just a UX nicety — a runaway client or bad actor could
  // otherwise generate unbounded LLM spend.
  const allowed = await checkRateLimit(`ai-chat:${session.userId}`, {
    max: 30,
    windowMs: 60 * 60 * 1000,
  });
  if (!allowed) {
    return { message: "You've sent a lot of messages in the last hour. Please try again later." };
  }

  // The plan's monthly allowance, shared by everyone in the company.
  if (!(await takeAiRequest(session.companyId))) {
    const plan = await getCompanyPlan(session.companyId);
    return {
      message: `Your company has used all ${plan.aiRequests.toLocaleString("en-US")} AI requests in the ${plan.name} plan this month. They reset on the 1st. An owner can buy more on the Billing page, or move to a bigger plan.`,
    };
  }

  const { content } = validated.data;

  await db.aiChatMessage.create({
    data: {
      role: "USER",
      content,
      companyId: session.companyId,
      userId: session.userId,
    },
  });

  // The latest part of the conversation: enough to follow on, without a
  // long chat growing slower and running into the AI's size limit.
  const history = (
    await db.aiChatMessage.findMany({
      where: { companyId: session.companyId, userId: session.userId, content: { not: "" } },
      orderBy: { createdAt: "desc" },
      take: 24,
      select: { role: true, content: true },
    })
  ).reverse();

  // The assistant sees what the user sees: the branch in the top bar switcher,
  // and only the modules their role opens.
  const { viewBranch } = await getBranchContext();
  const can = (key: ModuleKey) => canOpenModule(session, key);
  const page = formData.get("page");
  const [company, snapshot, openPage] = await Promise.all([
    db.company.findUnique({
      where: { id: session.companyId },
      select: { name: true },
    }),
    getBusinessSnapshot(session.companyId, viewBranch?.id ?? null),
    // Sent by the side panel: the page it is open beside.
    describeOpenPage(session.companyId, typeof page === "string" ? page : null, can),
  ]);

  // Created up front (with placeholder content) so any actions the assistant
  // proposes while generating this reply can link back to the message that
  // spawned them.
  const assistantMessage = await db.aiChatMessage.create({
    data: {
      role: "ASSISTANT",
      content: "",
      companyId: session.companyId,
      userId: session.userId,
    },
  });

  let finalContent: string;
  try {
    finalContent =
      (await generateAssistantReply(
        company?.name ?? "the company",
        session.companyId,
        session.userId,
        assistantMessage.id,
        formatSnapshotForPrompt(snapshot, can),
        history.map((message) => ({
          role: message.role === "USER" ? "user" : "assistant",
          content: message.content,
        })),
        viewBranch ? { id: viewBranch.id, name: viewBranch.name } : null,
        can,
        openPage
      )) || "I couldn't generate a response. Please try again.";
  } catch {
    finalContent = "Sorry, I ran into an error reaching the assistant. Please try again.";
  }

  await db.aiChatMessage.update({
    where: { id: assistantMessage.id },
    data: { content: tidyAssistantText(finalContent) },
  });

  revalidatePath("/dashboard/assistant");
  return undefined;
}

export async function clearChatHistory() {
  const session = await verifySession();

  await db.aiChatMessage.deleteMany({
    where: { companyId: session.companyId, userId: session.userId },
  });

  revalidatePath("/dashboard/assistant");
}

async function executeAiAction(
  companyId: string,
  type: string,
  input: string
): Promise<{ result?: unknown; error?: string }> {
  const args = JSON.parse(input);

  switch (type) {
    case "CREATE_TASK": {
      const project = await db.project.findUnique({
        where: { id: args.projectId, companyId },
        select: { id: true },
      });
      if (!project) return { error: "projectId does not belong to this company." };

      const task = await db.task.create({
        data: {
          title: args.title,
          description: args.description || undefined,
          dueDate: args.dueDate ? new Date(args.dueDate) : undefined,
          projectId: args.projectId,
        },
      });
      return { result: { taskId: task.id } };
    }
    case "UPDATE_TICKET_STATUS": {
      if (!TicketStatusValues.includes(args.status)) {
        return { error: "Invalid ticket status." };
      }
      await db.ticket.update({
        where: { id: args.ticketId, companyId },
        data: { status: args.status },
      });
      return { result: { ticketId: args.ticketId, status: args.status } };
    }
    case "UPDATE_TICKET_PRIORITY": {
      if (!TicketPriorityValues.includes(args.priority)) {
        return { error: "Invalid ticket priority." };
      }
      await db.ticket.update({
        where: { id: args.ticketId, companyId },
        data: { priority: args.priority },
      });
      return { result: { ticketId: args.ticketId, priority: args.priority } };
    }
    case "UPDATE_CUSTOMER_STATUS": {
      if (!CustomerStatusValues.includes(args.status)) {
        return { error: "Invalid customer status." };
      }
      await db.customer.update({
        where: { id: args.customerId, companyId },
        data: { status: args.status },
      });
      return { result: { customerId: args.customerId, status: args.status } };
    }
    case "CREATE_INVOICE": {
      const customer = await db.customer.findUnique({
        where: { id: args.customerId, companyId },
        select: { id: true },
      });
      if (!customer) return { error: "Customer no longer exists." };

      const dueDate = new Date(args.dueDate);
      if (Number.isNaN(dueDate.getTime())) return { error: "Invalid due date." };

      const invoiceNumber = await takeInvoiceNumber(db, companyId);

      const invoice = await db.invoice.create({
        data: { invoiceNumber, customerId: args.customerId, dueDate, companyId, branchId: await resolveNewRecordBranch() },
      });
      return { result: { invoiceId: invoice.id, invoiceNumber } };
    }
    case "SEND_OVERDUE_REMINDER": {
      const customer = await db.customer.findUnique({
        where: { id: args.customerId, companyId },
        select: { name: true, email: true },
      });
      if (!customer?.email) return { error: "Customer has no email on file." };

      const invoices = await db.invoice.findMany({
        where: { companyId, customerId: args.customerId, status: { in: ["SENT", "OVERDUE"] } },
        select: { invoiceNumber: true, totalAmount: true, amountPaid: true, amountCredited: true, dueDate: true },
      });
      if (invoices.length === 0) return { error: "No outstanding invoices for this customer." };

      const lines = invoices
        .map(
          (inv) =>
            `<li>${inv.invoiceNumber}: ${formatCurrency(balanceDue(inv))} owed, due ${formatDate(inv.dueDate)}</li>`
        )
        .join("");

      await sendEmailForCompany(companyId, {
        to: customer.email,
        subject: "Payment reminder: outstanding invoice(s)",
        html: `<p>Hi ${customer.name},</p><p>This is a friendly reminder that the following invoice(s) are outstanding:</p><ul>${lines}</ul><p>Please arrange payment at your earliest convenience.</p>`,
      });
      return { result: { customerEmail: customer.email, invoiceCount: invoices.length } };
    }
    default:
      return { error: `Unknown action type: ${type}` };
  }
}

export async function approveAiAction(actionId: string) {
  const session = await verifySession();

  if (!hasRole(session, ["OWNER", "ADMIN"])) {
    redirect("/dashboard/assistant?error=forbidden");
  }

  const action = await db.aiAction.findUnique({
    where: { id: actionId, companyId: session.companyId },
  });
  if (!action || action.status !== "PENDING") {
    return;
  }

  try {
    const { result, error } = await executeAiAction(session.companyId, action.type, action.input);
    await db.aiAction.update({
      where: { id: actionId },
      data: {
        status: error ? "FAILED" : "EXECUTED",
        error: error ?? null,
        result: result ? JSON.stringify(result) : null,
        decidedByUserId: session.userId,
        decidedAt: new Date(),
        executedAt: new Date(),
      },
    });
  } catch (err) {
    await db.aiAction.update({
      where: { id: actionId },
      data: {
        status: "FAILED",
        error: err instanceof Error ? err.message : "Unknown error while executing the action.",
        decidedByUserId: session.userId,
        decidedAt: new Date(),
        executedAt: new Date(),
      },
    });
  }

  revalidatePath("/dashboard/assistant");
  revalidatePath("/dashboard/projects");
  revalidatePath("/dashboard/support");
  revalidatePath("/dashboard/crm");
  revalidatePath("/dashboard/invoicing");
}

export async function rejectAiAction(actionId: string) {
  const session = await verifySession();

  if (!hasRole(session, ["OWNER", "ADMIN"])) {
    redirect("/dashboard/assistant?error=forbidden");
  }

  const action = await db.aiAction.findUnique({
    where: { id: actionId, companyId: session.companyId },
  });
  if (!action || action.status !== "PENDING") {
    return;
  }

  await db.aiAction.update({
    where: { id: actionId },
    data: {
      status: "REJECTED",
      decidedByUserId: session.userId,
      decidedAt: new Date(),
    },
  });

  revalidatePath("/dashboard/assistant");
}
