import "server-only";
import { db } from "@/lib/db";
import { emailServiceReady, sendEmail } from "@/lib/email";
import { cleanMessage, cleanPlace, cleanStack, fingerprint, isNoise } from "@/lib/error-rules";

/* Keeps what goes wrong and tells the platform operator: on the Errors page
   and the bell, by email when that is set up, and through the scheduled job
   on GitHub (tellAboutErrors), which emails even while email isn't set up. */

type Source = "server" | "browser" | "background";

export async function reportError(source: Source, error: unknown, at: { place: string; companyId?: string | null }) {
  try {
    const e = (error instanceof Error ? error : { message: String(error) }) as Error & { digest?: string };
    if (isNoise(e)) return;
    const message = cleanMessage(`${e.name && e.name !== "Error" ? `${e.name}: ` : ""}${e.message || "Unknown error"}`);
    const place = cleanPlace(at.place);
    const key = fingerprint(source, place, message);
    const now = new Date();
    const lastCompany = at.companyId ? ((await db.company.findUnique({ where: { id: at.companyId }, select: { name: true } }))?.name ?? null) : null;
    // Back after it was solved: that is news again.
    const again = await db.errorReport.updateMany({ where: { fingerprint: key, solvedAt: { not: null } }, data: { solvedAt: null, toldAt: null } });
    await db.errorReport.upsert({
      where: { fingerprint: key },
      create: { fingerprint: key, source, message, place, stack: cleanStack(e.stack), digest: e.digest ?? null, lastCompany, firstAt: now, lastAt: now },
      update: { count: { increment: 1 }, lastAt: now, digest: e.digest ?? null, ...(lastCompany && { lastCompany }), ...(again.count > 0 && { stack: cleanStack(e.stack) }) },
    });
  } catch (err) {
    // The alarm itself must never break a page; the database may be what is down.
    console.error("[errors] could not keep an error:", err);
  }
}

export const openErrors = () => db.errorReport.count({ where: { solvedAt: null } });

/** Errors nobody was told about yet, marked as told. Emails them too when
 * AIBOS can send email. Each kind of error is told once until it is solved. */
export async function tellAboutErrors(): Promise<{ message: string; place: string; count: number }[]> {
  const fresh = await db.errorReport.findMany({ where: { toldAt: null, solvedAt: null }, orderBy: { lastAt: "desc" }, take: 50, select: { id: true, message: true, place: true, count: true, lastCompany: true } });
  if (fresh.length === 0) return [];
  // Two runs at the same moment: only one of them tells.
  const { count } = await db.errorReport.updateMany({ where: { id: { in: fresh.map((f) => f.id) }, toldAt: null }, data: { toldAt: new Date() } });
  if (count === 0) return [];
  const to = process.env.PLATFORM_ADMIN_EMAIL;
  if (to && (await emailServiceReady())) {
    const safe = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    try {
      await sendEmail({
        to,
        subject: fresh.length === 1 ? "AIBOS: something broke" : `AIBOS: ${fresh.length} things broke`,
        html: `<p>These errors are new:</p><ul>${fresh.map((f) => `<li><b>${safe(f.message)}</b><br>${safe(f.place)}, ${f.count} ${f.count === 1 ? "time" : "times"}${f.lastCompany ? `, last at ${safe(f.lastCompany)}` : ""}</li>`).join("")}</ul><p><a href="${process.env.APP_BASE_URL ?? ""}/dashboard/admin/errors">Open the errors</a></p>`,
      });
    } catch (err) {
      console.error("[errors] alarm email failed:", err);
    }
  }
  return fresh.map(({ message, place, count: times }) => ({ message, place, count: times }));
}
