import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logEvent } from "@/lib/audit";
import { logWhere, namesIn, readLogFilter } from "@/lib/audit-log";
import { ACTIONS, describeChange, entityName } from "@/lib/audit-words";
import { toCsv } from "@/lib/csv";
import { requireRole } from "@/lib/dal";

/** The audit log as shown on screen, same filters, newest first. */
export async function GET(request: Request) {
  const session = await requireRole(["OWNER"]);
  await logEvent("EXPORT", { id: session.userId, companyId: session.companyId, name: session.name }, "Audit log");

  const filter = readLogFilter(Object.fromEntries(new URL(request.url).searchParams));
  const rows = await db.changeLog.findMany({ where: logWhere(session.companyId, filter), orderBy: { id: "desc" }, take: 20_000 });
  const names = await namesIn(session.companyId, rows);

  const csv = toCsv(
    ["Line", "When (South Africa)", "Who", "What", "Record", "Name", "Changes", "Address", "Device"],
    rows.map((r) => [
      r.id,
      r.at.toLocaleString("sv-SE", { timeZone: "Africa/Johannesburg" }),
      r.userName ?? "AIBOS",
      ACTIONS[r.action] ?? r.action,
      entityName(r.entity),
      r.label,
      describeChange(r, names)
        .map((c) => `${c.field}: ${[c.from, c.to].filter((v) => v !== undefined).join(" → ")}`)
        .join("; "),
      r.ip,
      r.device,
    ])
  );
  return new NextResponse(csv, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="audit_log.csv"`, "Cache-Control": "private, no-store" },
  });
}
