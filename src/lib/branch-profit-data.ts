import "server-only";
import { db } from "@/lib/db";
import { profitByBranch } from "@/lib/branch-profit";

/**
 * Income, expenses and net per branch in a period. Always
 * company wide: it exists to compare branches side by side.
 */
export async function getProfitByBranch(companyId: string, range: { from: Date; to: Date }) {
  const date = { gte: range.from, lte: range.to };
  const [transactions, branches] = await Promise.all([
    db.transaction.findMany({
      where: { companyId, date },
      select: { type: true, amount: true, branchId: true },
    }),
    db.branch.findMany({
      where: { companyId, OR: [{ active: true }, { transactions: { some: { date } } }] },
      orderBy: [{ isMain: "desc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
  ]);
  return profitByBranch(transactions, branches);
}
