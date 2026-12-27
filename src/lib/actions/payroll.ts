"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { booksLocked, payRunNeedsSecondPerson } from "@/lib/fraud-guard";
import { logAudit } from "@/lib/audit";
import { bookWages, unbookWages } from "@/lib/payroll-booking";
import { formatDate } from "@/lib/utils";
import { computeNetPay, computePayrollRunTotal } from "@/lib/payroll-math";
import {
  PayrollRunSchema,
  PayrollItemSchema,
  PayrollRunStatusValues,
  type PayrollRunFormState,
  type PayrollItemFormState,
} from "@/lib/validation/payroll";

async function recomputePayrollRunTotal(payrollRunId: string) {
  const items = await db.payrollItem.findMany({
    where: { payrollRunId },
    select: { netPay: true },
  });
  const totalAmount = computePayrollRunTotal(items);
  await db.payrollRun.update({ where: { id: payrollRunId }, data: { totalAmount } });
}

/** Pay that was found on the bank statement really left the bank. */
async function runMatchedWithBank(companyId: string, payrollRunId: string) {
  const items = await db.payrollItem.findMany({ where: { payrollRunId, payrollRun: { companyId } }, select: { id: true } });
  const m = await db.bankMatch.findFirst({ where: { line: { companyId }, OR: [{ kind: "PAYROLL_RUN", recordId: payrollRunId }, { kind: "PAYROLL_ITEM", recordId: { in: items.map((i) => i.id) } }] }, select: { id: true } });
  return m ? "This pay is matched with your bank statement, so the run stays paid. Undo the match under Accounting, Bank first." : null;
}

/** Tells PAYE and UIF apart on pay from before AIBOS kept them apart. The
 * total deducted stays the same, so this also works on a paid run. */
export async function splitDeductions(payrollRunId: string, itemId: string, formData: FormData) {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const back = `/dashboard/payroll/${payrollRunId}`;
  const [paye, uif] = ["paye", "uif"].map((k) => Math.round(Number(formData.get(k) || 0) * 100) / 100);
  const item = await db.payrollItem.findFirst({ where: { id: itemId, payrollRunId, payrollRun: { companyId: session.companyId } }, select: { deductions: true } });
  if (!item) redirect(back);
  if (!(paye >= 0 && uif >= 0)) redirect(`${back}?error=invalid`);
  if (paye + uif > item.deductions + 0.004) redirect(`${back}?why=${encodeURIComponent("PAYE and UIF together can't be more than what was deducted.")}`);
  await db.payrollItem.update({ where: { id: itemId }, data: { paye, uif } });
  revalidatePath(back);
  redirect(back);
}

export async function createPayrollRun(
  _state: PayrollRunFormState,
  formData: FormData
): Promise<PayrollRunFormState> {
  const session = await requireRole(["OWNER", "ADMIN"]);

  const validated = PayrollRunSchema.safeParse({
    periodStart: formData.get("periodStart"),
    periodEnd: formData.get("periodEnd"),
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors };
  }

  const payrollRun = await db.payrollRun.create({
    data: {
      periodStart: new Date(validated.data.periodStart),
      periodEnd: new Date(validated.data.periodEnd),
      companyId: session.companyId,
    },
  });

  revalidatePath("/dashboard/payroll");
  redirect(`/dashboard/payroll/${payrollRun.id}`);
}

export async function updatePayrollRunStatus(payrollRunId: string, formData: FormData) {
  const session = await requireRole(["OWNER", "ADMIN"]);

  const status = formData.get("status");
  if (
    typeof status !== "string" ||
    !PayrollRunStatusValues.includes(status as (typeof PayrollRunStatusValues)[number])
  ) {
    return;
  }

  const run = await db.payrollRun.findUnique({
    where: { id: payrollRunId, companyId: session.companyId },
    select: { status: true, periodStart: true, periodEnd: true },
  });
  if (!run || run.status === status) return;

  const back = `/dashboard/payroll/${payrollRunId}`;
  if (status === "PAID") {
    const second = await payRunNeedsSecondPerson(session.companyId, payrollRunId, session.userId);
    if (second) redirect(`${back}?why=${encodeURIComponent(second)}`);
  }
  if (run.status === "PAID") {
    const onBank = await runMatchedWithBank(session.companyId, payrollRunId);
    if (onBank) redirect(`${back}?why=${encodeURIComponent(onBank)}`);
  }
  if (status === "PAID" || run.status === "PAID") {
    const booked = await db.transaction.findFirst({ where: { companyId: session.companyId, id: { startsWith: `payroll-${payrollRunId}-` } }, select: { date: true } });
    const locked = await booksLocked(session.companyId, run.status === "PAID" ? booked?.date : run.periodEnd);
    if (locked) redirect(`${back}?why=${encodeURIComponent(locked)}`);
  }

  await db.$transaction(async (tx) => {
    // Only from the status just read: two clicks at once change it once.
    const changed = await tx.payrollRun.updateMany({
      where: { id: payrollRunId, companyId: session.companyId, status: run.status },
      data: {
        status: status as (typeof PayrollRunStatusValues)[number],
        processedAt: status === "DRAFT" ? null : new Date(),
      },
    });
    if (changed.count === 0) return;
    if (status === "PAID") {
      await bookWages(tx, session.companyId, payrollRunId, `${formatDate(run.periodStart)} to ${formatDate(run.periodEnd)}`);
    } else if (run.status === "PAID") {
      await unbookWages(tx, session.companyId, payrollRunId);
    }
  });

  await logAudit(session.companyId, session.userId, "payroll_run.status_changed", "PayrollRun", payrollRunId, {
    status,
  });

  revalidatePath(`/dashboard/payroll/${payrollRunId}`);
  revalidatePath("/dashboard/payroll");
  revalidatePath("/dashboard/accounting");
}

export async function duplicatePayrollRun(payrollRunId: string, formData: FormData) {
  const session = await requireRole(["OWNER", "ADMIN"]);

  const validated = PayrollRunSchema.safeParse({
    periodStart: formData.get("periodStart"),
    periodEnd: formData.get("periodEnd"),
  });
  if (!validated.success) {
    redirect(`/dashboard/payroll/${payrollRunId}?error=invalid`);
  }

  const source = await db.payrollRun.findUnique({
    where: { id: payrollRunId, companyId: session.companyId },
    include: { items: true },
  });
  if (!source) redirect("/dashboard/payroll?error=invalid");

  const newRun = await db.payrollRun.create({
    data: {
      companyId: session.companyId,
      periodStart: new Date(validated.data.periodStart),
      periodEnd: new Date(validated.data.periodEnd),
      totalAmount: source.totalAmount,
    },
  });

  if (source.items.length > 0) {
    await db.payrollItem.createMany({
      data: source.items.map((item) => ({
        payrollRunId: newRun.id,
        employeeId: item.employeeId,
        grossPay: item.grossPay,
        deductions: item.deductions,
        paye: item.paye,
        uif: item.uif,
        netPay: item.netPay,
      })),
    });
  }

  revalidatePath("/dashboard/payroll");
  redirect(`/dashboard/payroll/${newRun.id}`);
}

export async function deletePayrollRun(payrollRunId: string) {
  const session = await requireRole(["OWNER", "ADMIN"]);

  // A paid run is what people were paid: it stays until it is moved back.
  const { count } = await db.payrollRun.deleteMany({
    where: { id: payrollRunId, companyId: session.companyId, status: { not: "PAID" } },
  });
  if (count === 0) redirect(`/dashboard/payroll/${payrollRunId}?error=payroll-paid-locked`);

  revalidatePath("/dashboard/payroll");
  redirect("/dashboard/payroll");
}

export async function addPayrollItem(
  payrollRunId: string,
  _state: PayrollItemFormState,
  formData: FormData
): Promise<PayrollItemFormState> {
  const session = await requireRole(["OWNER", "ADMIN"]);

  const validated = PayrollItemSchema.safeParse({
    employeeId: formData.get("employeeId"),
    grossPay: formData.get("grossPay"),
    paye: formData.get("paye") || 0,
    uif: formData.get("uif") || 0,
    other: formData.get("other") || 0,
  });

  if (!validated.success) {
    return { errors: validated.error.flatten().fieldErrors };
  }

  const payrollRun = await db.payrollRun.findUnique({
    where: { id: payrollRunId, companyId: session.companyId },
    select: { status: true },
  });
  if (!payrollRun) {
    return { message: "Payroll run not found." };
  }
  if (payrollRun.status === "PAID") {
    return { message: "This run is paid, so it can't change. Move it back to Processed first." };
  }

  const employee = await db.employee.findUnique({
    where: { id: validated.data.employeeId, companyId: session.companyId, ...(await lockedWhere()) },
    select: { id: true },
  });
  if (!employee) {
    return { errors: { employeeId: ["Select a valid employee."] } };
  }

  const { grossPay, paye, uif, other } = validated.data;
  const deductions = Math.round((paye + uif + other) * 100) / 100;
  if (deductions > grossPay) {
    return { errors: { other: ["Deductions cannot exceed gross pay."] } };
  }

  await db.payrollItem.create({
    data: {
      payrollRunId,
      employeeId: employee.id,
      grossPay,
      deductions,
      paye,
      uif,
      netPay: computeNetPay(grossPay, deductions),
    },
  });

  await recomputePayrollRunTotal(payrollRunId);

  revalidatePath(`/dashboard/payroll/${payrollRunId}`);
  return undefined;
}

export async function removePayrollItem(payrollRunId: string, itemId: string) {
  const session = await requireRole(["OWNER", "ADMIN"]);

  const { count } = await db.payrollItem.deleteMany({
    where: { id: itemId, payrollRunId, payrollRun: { companyId: session.companyId, status: { not: "PAID" } } },
  });
  if (count === 0) redirect(`/dashboard/payroll/${payrollRunId}?error=payroll-paid-locked`);

  await recomputePayrollRunTotal(payrollRunId);

  revalidatePath(`/dashboard/payroll/${payrollRunId}`);
}
