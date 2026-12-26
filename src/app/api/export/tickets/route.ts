import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/audit";
import { toCsv } from "@/lib/csv";

export async function GET() {
  const session = await requireModuleApi("support");
  if (session instanceof Response) return session;
  await logEvent("EXPORT", { id: session.userId, companyId: session.companyId, name: session.name }, "Tickets");

  const tickets = await db.ticket.findMany({
    where: { companyId: session.companyId },
    orderBy: { createdAt: "desc" },
    select: {
      subject: true,
      status: true,
      priority: true,
      createdAt: true,
      customer: { select: { name: true } },
      assignee: { select: { name: true } },
    },
  });

  const csv = toCsv(
    ["Subject", "Customer", "Status", "Priority", "Assignee", "Created At"],
    tickets.map((t) => [t.subject, t.customer.name, t.status, t.priority, t.assignee?.name, t.createdAt])
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="tickets.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
