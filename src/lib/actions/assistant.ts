"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser, verifySession, hasRole } from "@/lib/dal";
import { canOpenModule, type ModuleKey } from "@/lib/role-access";
import { tidyAssistantText } from "@/lib/assistant-text";
import { db } from "@/lib/db";
import { getBranchContext } from "@/lib/branches";
import { createAiInvoice } from "@/lib/ai-invoice";
import { customersToChase, emailChase } from "@/lib/chase-data";
import { checkRateLimit } from "@/lib/rate-limit";
import { getCompanyPlan, takeAiRequest } from "@/lib/plan-limits";
import { generateAssistantReply } from "@/lib/ai";
import { describeOpenPage } from "@/lib/copilot-page";
import { getBusinessSnapshot, formatSnapshotForPrompt } from "@/lib/business-snapshot";
import { ChatMessageSchema, type ChatMessageFormState } from "@/lib/validation/assistant";
import { TicketStatusValues, TicketPriorityValues } from "@/lib/validation/support";
import { AiInvoiceSchema, CustomerStatusValues } from "@/lib/validation/ai-actions";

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
  userId: string,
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
      const invoice = AiInvoiceSchema.safeParse(args);
      if (!invoice.success) return { error: "This was prepared by an older version. Ask the assistant again." };
      return createAiInvoice(companyId, userId, invoice.data);
    }
    case "SEND_OVERDUE_REMINDER": {
      const user = await getCurrentUser();
      const [customer] = await customersToChase(companyId, { name: user.name, company: user.company.name }, String(args.customerId));
      if (!customer) return { error: "Nothing is late for this customer any more." };
      const { email } = customer;
      if (!email) return { error: "Customer has no email on file." };
      await emailChase(companyId, { ...customer, email }, { id: userId, company: user.company.name });
      return { result: { customerEmail: email, invoiceCount: customer.count } };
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
  // Claimed first: two quick presses must not make two invoices.
  const claimed = await db.aiAction.updateMany({ where: { id: actionId, companyId: session.companyId, status: "PENDING" }, data: { status: "APPROVED" } });
  if (claimed.count === 0) return;

  try {
    const { result, error } = await executeAiAction(session.companyId, session.userId, action.type, action.input);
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
  revalidatePath("/dashboard/invoicing", "layout");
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

  await db.aiAction.updateMany({
    where: { id: actionId, companyId: session.companyId, status: "PENDING" },
    data: {
      status: "REJECTED",
      decidedByUserId: session.userId,
      decidedAt: new Date(),
    },
  });

  revalidatePath("/dashboard/assistant");
}
