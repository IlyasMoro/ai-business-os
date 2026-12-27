import { NextResponse } from "next/server";
import { requireModuleApi } from "@/lib/dal";
import { certificates } from "@/lib/sars-data";
import { employerProblems, personProblems, sarsFile } from "@/lib/sars";
import { logAudit } from "@/lib/audit";

/** The e@syFile import file. Holds id and bank numbers, so each download is
 * in the audit log and only an owner or admin gets it. */
export async function GET(request: Request) {
  const session = await requireModuleApi("payroll");
  if (session instanceof Response) return session;
  const q = new URL(request.url).searchParams;
  const year = Number(q.get("year"));
  const [interim, live] = [q.get("half") === "1", q.get("live") === "1"];
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return new NextResponse("Not found", { status: 404 });
  const { employer, list } = await certificates(session.companyId, year, interim);
  if (list.length === 0 || employerProblems(employer).length > 0 || list.some((c) => personProblems(c).length > 0)) return new NextResponse("Some details are still missing. The SARS page shows which.", { status: 409, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  await logAudit(session.companyId, session.userId, "sars.file_downloaded", "SarsFile", `${year}${interim ? "-08" : "-02"}`, { live, certificates: list.length });
  return new NextResponse(sarsFile({ employer, year, interim, certificates: list, live }), { headers: { "Content-Type": "text/plain; charset=us-ascii", "Content-Disposition": `attachment; filename="IRP5-${year}-${interim ? "August" : "February"}-${live ? "live" : "test"}.txt"`, "Cache-Control": "private, no-store" } });
}
