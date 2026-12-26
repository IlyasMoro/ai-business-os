import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/audit";
import { toCsv } from "@/lib/csv";
import { branchWhere } from "@/lib/branches";

export async function GET() {
  const session = await requireModuleApi("accounting");
  if (session instanceof Response) return session;
  await logEvent("EXPORT", { id: session.userId, companyId: session.companyId, name: session.name }, "Transactions");

  const transactions = await db.transaction.findMany({
    where: { companyId: session.companyId, ...(await branchWhere()) },
    orderBy: { date: "desc" },
    select: { date: true, type: true, category: true, amount: true, description: true, branch: { select: { name: true } } },
  });

  const csv = toCsv(
    ["Date", "Type", "Category", "Amount", "Description", "Branch"],
    transactions.map((t) => [t.date, t.type, t.category, t.amount, t.description, t.branch?.name ?? "Company wide"])
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="transactions.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
