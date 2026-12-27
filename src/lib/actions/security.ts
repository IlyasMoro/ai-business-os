"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { parseMoney, protectionProblem } from "@/lib/protection";

const PAGE = "/dashboard/security";

/** Only an owner decides what a warning means. */
export async function decideAlert(alertId: string, status: "OPEN" | "CLEARED" | "CONFIRMED", formData: FormData) {
  const session = await requireRole(["OWNER"]);
  if (!["OPEN", "CLEARED", "CONFIRMED"].includes(status)) return;
  const note = String(formData.get("note") ?? "").trim().slice(0, 500);
  await db.fraudAlert.updateMany({
    where: { id: alertId, companyId: session.companyId },
    data: { status, ...(note && { note }), decidedBy: status === "OPEN" ? null : session.name, decidedAt: status === "OPEN" ? null : new Date() },
  });
  revalidatePath("/dashboard", "layout");
}

export async function saveProtection(formData: FormData) {
  const session = await requireRole(["OWNER"]);
  const back = `${PAGE}/protection`;
  const until = String(formData.get("booksLockedUntil") ?? "");
  const data = {
    booksLockedUntil: until ? new Date(until) : null,
    twoPersonPayroll: formData.get("twoPersonPayroll") === "on",
    twoPersonPurchases: formData.get("twoPersonBuying") === "on" ? parseMoney(formData.get("twoPersonPurchases")) : null,
    dayStart: Number(formData.get("dayStart")),
    dayEnd: Number(formData.get("dayEnd")),
    requireTwoStep: formData.get("requireTwoStep") === "on",
  };
  const team = await db.user.groupBy({ by: ["role"], where: { companyId: session.companyId }, _count: true });
  const count = (roles: string[]) => team.filter((t) => roles.includes(t.role)).reduce((n, t) => n + t._count, 0);
  const problem = protectionProblem(data, { buying: formData.get("twoPersonBuying") === "on", managers: count(["OWNER", "ADMIN"]), people: count(["OWNER", "ADMIN", "EMPLOYEE"]), now: new Date() });
  if (problem) redirect(`${back}?why=${encodeURIComponent(problem)}`);

  await db.fraudSettings.upsert({ where: { companyId: session.companyId }, create: { ...data, companyId: session.companyId }, update: data });
  revalidatePath(PAGE, "layout");
  redirect(`${back}?saved=1`);
}
