import { logEvent } from "@/lib/audit";
import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { toCsv } from "@/lib/csv";
import { getProfitByBranch } from "@/lib/branch-profit-data";
import { reportRange } from "@/lib/report-range";
import { PROFIT_CSV_HEADERS, profitCsvRows } from "@/lib/branch-profit";

export async function GET(request: Request) {
  const session = await requireModuleApi("reports");
  if (session instanceof Response) return session;
  await logEvent("EXPORT", { id: session.userId, companyId: session.companyId, name: session.name }, "Profit by branch");
  const { rows, total } = await getProfitByBranch(
    session.companyId,
    reportRange(Object.fromEntries(new URL(request.url).searchParams))
  );
  const csv = toCsv(PROFIT_CSV_HEADERS, profitCsvRows(rows, total));

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="profit_by_branch.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
