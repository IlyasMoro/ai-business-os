import "server-only";
import { db } from "@/lib/db";
import { formatCurrency, formatDate } from "@/lib/utils";

/* The rules a company switched on in Security, Protection. Each answers with
   the reason to show, or null when it may go ahead. The books lock is also
   enforced by the database itself. */

export async function booksLocked(companyId: string, ...dates: (Date | null | undefined)[]): Promise<string | null> {
  const s = await db.fraudSettings.findUnique({ where: { companyId }, select: { booksLockedUntil: true } });
  if (!s?.booksLockedUntil) return null;
  const firstOpen = s.booksLockedUntil.getTime() + 86_400_000;
  if (!dates.some((d) => d && d.getTime() < firstOpen)) return null;
  return `The books are closed up to ${formatDate(s.booksLockedUntil)}, so money on or before that day can't change. The owner can open them in Security.`;
}

/** Two person rule for payroll: who put people on the run can't pay it. */
export async function payRunNeedsSecondPerson(companyId: string, payrollRunId: string, userId: string): Promise<string | null> {
  const s = await db.fraudSettings.findUnique({ where: { companyId }, select: { twoPersonPayroll: true } });
  if (!s?.twoPersonPayroll) return null;
  const touched = await db.changeLog.count({
    where: {
      companyId,
      userId,
      entity: "PayrollItem",
      OR: [{ after: { path: ["payrollRunId"], equals: payrollRunId } }, { before: { path: ["payrollRunId"], equals: payrollRunId } }],
    },
  });
  return touched > 0 ? "You put people on this pay run, so someone else has to mark it paid. That is the two person rule from Security." : null;
}

/** Two person rule for buying: who made a big order can't also receive it. */
export async function receiptNeedsSecondPerson(companyId: string, po: { id: string; totalAmount: number }, userId: string): Promise<string | null> {
  const s = await db.fraudSettings.findUnique({ where: { companyId }, select: { twoPersonPurchases: true } });
  if (s?.twoPersonPurchases == null || po.totalAmount < s.twoPersonPurchases) return null;
  const own = await db.changeLog.count({ where: { companyId, userId, entity: "PurchaseOrder", entityId: po.id, action: "CREATE" } });
  return own > 0 ? `You made this order. From ${formatCurrency(s.twoPersonPurchases)}, someone else has to receive it. That is the two person rule from Security.` : null;
}
