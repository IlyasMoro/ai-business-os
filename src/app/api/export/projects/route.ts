import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/audit";
import { toCsv } from "@/lib/csv";

export async function GET() {
  const session = await requireModuleApi("projects");
  if (session instanceof Response) return session;
  await logEvent("EXPORT", { id: session.userId, companyId: session.companyId, name: session.name }, "Projects");

  const projects = await db.project.findMany({
    where: { companyId: session.companyId },
    orderBy: { createdAt: "desc" },
    select: { name: true, status: true, dueDate: true, createdAt: true, customer: { select: { name: true } } },
  });

  const csv = toCsv(
    ["Name", "Customer", "Status", "Due Date", "Created At"],
    projects.map((p) => [p.name, p.customer?.name, p.status, p.dueDate, p.createdAt])
  );

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="projects.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
