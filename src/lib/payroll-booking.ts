import type { Prisma } from "@/generated/prisma/client";

/* Wages in Accounting. Paying a payroll run books one expense per branch, at
   gross pay: what the company spends, whether it goes to the employee, SARS
   or UIF. Moving the run back from Paid takes them out again.

   The expense's id is made from the run's, so it can always be found and a
   run can never be booked twice. */

const PREFIX = "payroll-";

export const wagesId = (runId: string, branchId: string | null) => `${PREFIX}${runId}-${branchId ?? "company"}`;

/** The payroll run behind an expense, or null for any other transaction. */
export function payrollRunOf(transactionId: string): string | null {
  return transactionId.startsWith(PREFIX) ? transactionId.slice(PREFIX.length).split("-")[0] : null;
}

/** Gross pay per branch, rounded to cents, leaving out branches with none. */
export function wagesByBranch(items: { grossPay: number; branchId: string | null }[]): { branchId: string | null; amount: number }[] {
  const totals = new Map<string | null, number>();
  for (const i of items) totals.set(i.branchId, (totals.get(i.branchId) ?? 0) + i.grossPay);
  return [...totals].map(([branchId, amount]) => ({ branchId, amount: Math.round(amount * 100) / 100 })).filter((w) => w.amount > 0);
}

/** Paid before the period ends, the wages count from today, never from a day still to come. */
export const wagesDate = (periodEnd: Date, now: Date) => (periodEnd < now ? periodEnd : now);

export async function bookWages(tx: Prisma.TransactionClient, companyId: string, runId: string, label: string, now = new Date()) {
  const run = await tx.payrollRun.findFirstOrThrow({
    where: { id: runId, companyId },
    select: { periodEnd: true, items: { select: { grossPay: true, employee: { select: { branchId: true } } } } },
  });
  const wages = wagesByBranch(run.items.map((i) => ({ grossPay: i.grossPay, branchId: i.employee.branchId })));
  await tx.transaction.createMany({
    data: wages.map((w) => ({
      id: wagesId(runId, w.branchId),
      type: "EXPENSE" as const,
      category: "Wages",
      amount: w.amount,
      description: `Payroll ${label}`,
      date: wagesDate(run.periodEnd, now),
      companyId,
      branchId: w.branchId,
    })),
    skipDuplicates: true,
  });
}

export const unbookWages = (tx: Prisma.TransactionClient, companyId: string, runId: string) =>
  tx.transaction.deleteMany({ where: { companyId, id: { startsWith: `${PREFIX}${runId}-` } } });
