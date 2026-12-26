import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/audit";
import { branchWhere } from "@/lib/branches";
import { LEAVE_LABEL } from "@/lib/leave";
import { toCsv } from "@/lib/csv";

export async function GET() {
  const session = await requireModuleApi("hr");
  if (session instanceof Response) return session;
  await logEvent("EXPORT", { id: session.userId, companyId: session.companyId, name: session.name }, "Leave");

  const leave = await db.leaveRequest.findMany({
    where: { companyId: session.companyId, employee: await branchWhere() },
    orderBy: { startDate: "desc" },
    include: { employee: { select: { name: true } } },
  });

  const csv = toCsv(
    ["Employee", "Kind", "Status", "First Day", "Last Day", "Working Days", "Note"],
    leave.map((l) => [l.employee.name, LEAVE_LABEL[l.type], l.status, l.startDate, l.endDate, l.days, l.note])
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leave.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
