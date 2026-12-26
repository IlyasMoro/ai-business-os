import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/audit";
import { toCsv } from "@/lib/csv";

export async function GET() {
  const session = await requireModuleApi("payroll");
  if (session instanceof Response) return session;
  await logEvent("EXPORT", { id: session.userId, companyId: session.companyId, name: session.name }, "Payroll");

  const items = await db.payrollItem.findMany({
    where: { payrollRun: { companyId: session.companyId } },
    orderBy: { payrollRun: { periodStart: "desc" } },
    select: {
      grossPay: true,
      deductions: true,
      netPay: true,
      employee: { select: { name: true } },
      payrollRun: { select: { periodStart: true, periodEnd: true, status: true } },
    },
  });

  const csv = toCsv(
    ["Employee", "Period Start", "Period End", "Run Status", "Gross Pay", "Deductions", "Net Pay"],
    items.map((i) => [
      i.employee.name,
      i.payrollRun.periodStart,
      i.payrollRun.periodEnd,
      i.payrollRun.status,
      i.grossPay,
      i.deductions,
      i.netPay,
    ])
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="payroll.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
