"use server";

import { formatCurrency } from "@/lib/utils";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole, verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { TransactionSchema, type TransactionFormState } from "@/lib/validation/accounting";
import { suggestTransactionCategory } from "@/lib/ai-categorize";
import { checkRateLimit } from "@/lib/rate-limit";
import { takeAiRequest } from "@/lib/plan-limits";
import { bankMatchBlocker } from "@/lib/bank-data";
import { booksLocked } from "@/lib/fraud-guard";
import { transactionSource } from "@/lib/transaction-source";
import { checkCostObject, getControllingSettings } from "@/lib/controlling";

/** Cost object and budget check shared by create and update. */
/**
 * Branch for a manual entry: the one picked, else the cost center's
 * branch, else company wide (null). `keepId` lets an entry keep a branch
 * that has since been deactivated.
 */
async function transactionBranch(
  companyId: string,
  raw: FormDataEntryValue | null,
  costCenterId: string | null,
  keepId: string | null = null
): Promise<string | null | "invalid"> {
  const picked = typeof raw === "string" && raw ? raw : null;
  if (picked) {
    const branch = await db.branch.findUnique({ where: { id: picked, companyId }, select: { active: true } });
    if (!branch || (!branch.active && picked !== keepId)) return "invalid";
    return picked;
  }
  if (!costCenterId) return null;
  const center = await db.costCenter.findUnique({ where: { id: costCenterId, companyId }, select: { branchId: true } });
  return center?.branchId ?? null;
}

async function controlCost(
  companyId: string,
  data: { type: "INCOME" | "EXPENSE"; amount: number },
  date: Date,
  costObject: FormDataEntryValue | null,
  excludeTransactionId?: string
) {
  const settings = await getControllingSettings(companyId);
  const check = await checkCostObject({
    companyId,
    settings,
    type: data.type,
    costObject: typeof costObject === "string" && costObject ? costObject : undefined,
    amount: data.amount,
    date,
    excludeTransactionId,
  });
  if (!check.ok) return { error: check.message } as const;
  const a = check.availability;
  if (a?.result === "BLOCK") {
    return {
      error: `Blocked by budget control: this would put ${check.objectLabel} ${formatCurrency(a.overBy)} over budget (${formatCurrency(Math.max(0, a.available))} still available).`,
    } as const;
  }
  return {
    costCenterId: check.costCenterId,
    internalOrderId: check.internalOrderId,
    warning: a?.result === "WARN" ? `?warning=budget&over=${a.overBy.toFixed(2)}` : "",
  } as const;
}

export async function suggestCategory(description: string, type: "INCOME" | "EXPENSE") {
  const session = await verifySession();

  if (!description.trim()) return null;

  const allowed = await checkRateLimit(`ai-suggest:${session.userId}`, {
    max: 40,
    windowMs: 60 * 60 * 1000,
  });
  if (!allowed) return null;
  // Suggestions are optional, so a used up plan allowance just skips them.
  if (!(await takeAiRequest(session.companyId))) return null;

  const existing = await db.transaction.findMany({
    where: { companyId: session.companyId },
    select: { category: true },
    distinct: ["category"],
    take: 30,
  });

  try {
    return await suggestTransactionCategory(description, type, existing.map((t) => t.category));
  } catch {
    return null;
  }
}

export async function createTransaction(
  _state: TransactionFormState,
  formData: FormData
): Promise<TransactionFormState> {
  const session = await requireRole(["OWNER", "ADMIN"]);

  const validated = TransactionSchema.safeParse({
    type: formData.get("type"),
    category: formData.get("category"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    description: formData.get("description"),
    // The project picker only renders when projects exist, so the field can be absent.
    projectId: formData.get("projectId") || undefined,
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors };
  }

  const { date, description, projectId, ...rest } = validated.data;
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) {
    return { errors: { date: ["Enter a valid date."] } };
  }
  const locked = await booksLocked(session.companyId, parsedDate);
  if (locked) return { errors: { date: [locked] } };

  if (projectId) {
    const project = await db.project.findUnique({
      where: { id: projectId, companyId: session.companyId },
      select: { id: true },
    });
    if (!project) {
      return { errors: { projectId: ["Select a valid project."] } };
    }
  }

  const control = await controlCost(session.companyId, rest, parsedDate, formData.get("costObject"));
  if ("error" in control) return { message: control.error };
  const branchId = await transactionBranch(session.companyId, formData.get("branchId"), control.costCenterId);
  if (branchId === "invalid") return { message: "Choose an active branch, or company wide." };

  const transaction = await db.transaction.create({
    data: {
      ...rest,
      date: parsedDate,
      description: description || undefined,
      projectId: projectId || undefined,
      costCenterId: control.costCenterId,
      internalOrderId: control.internalOrderId,
      branchId,
      companyId: session.companyId,
    },
  });

  revalidatePath("/dashboard/accounting");
  revalidatePath("/dashboard/controlling");
  if (projectId) revalidatePath(`/dashboard/projects/${projectId}`);
  redirect(`/dashboard/accounting/${transaction.id}${control.warning}`);
}

export async function updateTransaction(
  transactionId: string,
  _state: TransactionFormState,
  formData: FormData
): Promise<TransactionFormState> {
  const session = await requireRole(["OWNER", "ADMIN"]);

  const validated = TransactionSchema.safeParse({
    type: formData.get("type"),
    category: formData.get("category"),
    amount: formData.get("amount"),
    date: formData.get("date"),
    description: formData.get("description"),
    // The project picker only renders when projects exist, so the field can be absent.
    projectId: formData.get("projectId") || undefined,
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors };
  }

  const { date, description, projectId, ...rest } = validated.data;
  const parsedDate = new Date(date);
  if (Number.isNaN(parsedDate.getTime())) {
    return { errors: { date: ["Enter a valid date."] } };
  }

  if (projectId) {
    const project = await db.project.findUnique({
      where: { id: projectId, companyId: session.companyId },
      select: { id: true },
    });
    if (!project) {
      return { errors: { projectId: ["Select a valid project."] } };
    }
  }

  const control = await controlCost(session.companyId, rest, parsedDate, formData.get("costObject"), transactionId);
  if ("error" in control) return { message: control.error };
  const existing = await db.transaction.findUnique({
    where: { id: transactionId, companyId: session.companyId },
    select: { branchId: true, type: true, amount: true, date: true },
  });
  if (!existing) return { message: "This transaction no longer exists." };
  const source = await transactionSource(session.companyId, transactionId);
  if (source?.kind === "payroll run") return { message: `This comes from ${source.label}, so it can't change here. ${source.undo}` };
  if (rest.type !== existing.type || rest.amount !== existing.amount || existing.date.getTime() !== parsedDate.getTime()) {
    const locked = await booksLocked(session.companyId, existing.date, parsedDate);
    if (locked) return { errors: { date: [locked] } };
  }
  const sameDay = existing.date.toISOString().slice(0, 10) === parsedDate.toISOString().slice(0, 10);
  if (source && (rest.type !== existing.type || rest.amount !== existing.amount || !sameDay)) {
    return { message: `The type, amount and date come from ${source.label}, so they can't change here. ${source.undo}` };
  }
  if (rest.type !== existing.type || rest.amount !== existing.amount) {
    const matched = await bankMatchBlocker(session.companyId, "TRANSACTION", transactionId);
    if (matched) return { message: matched };
  }
  const branchId = await transactionBranch(session.companyId, formData.get("branchId"), control.costCenterId, existing.branchId);
  if (branchId === "invalid") return { message: "Choose an active branch, or company wide." };

  await db.transaction.update({
    where: { id: transactionId, companyId: session.companyId },
    data: {
      ...rest,
      date: parsedDate,
      description: description || null,
      projectId: projectId || null,
      costCenterId: control.costCenterId,
      internalOrderId: control.internalOrderId,
      // Only touch the branch when the form offers the field (two or more branches).
      ...(formData.has("branchId") ? { branchId } : {}),
    },
  });

  revalidatePath("/dashboard/accounting");
  revalidatePath(`/dashboard/accounting/${transactionId}`);
  revalidatePath("/dashboard/controlling");
  if (projectId) revalidatePath(`/dashboard/projects/${projectId}`);
  redirect(`/dashboard/accounting/${transactionId}${control.warning}`);
}

export async function deleteTransaction(transactionId: string) {
  const session = await requireRole(["OWNER", "ADMIN"]);

  const doomed = await db.transaction.findFirst({ where: { id: transactionId, companyId: session.companyId }, select: { date: true } });
  if (await booksLocked(session.companyId, doomed?.date)) redirect(`/dashboard/accounting/${transactionId}?error=books-locked`);
  if (await bankMatchBlocker(session.companyId, "TRANSACTION", transactionId)) redirect(`/dashboard/accounting/${transactionId}?error=bank-matched`);
  if (await transactionSource(session.companyId, transactionId)) redirect(`/dashboard/accounting/${transactionId}?error=transaction-linked`);

  await db.transaction.delete({
    where: { id: transactionId, companyId: session.companyId },
  });

  revalidatePath("/dashboard/accounting");
  redirect("/dashboard/accounting");
}
