"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";

const KEYS = ["logo", "products", "customers", "suppliers", "opening", "staff", "team", "sale"];

/** Not needed, or needed after all. */
export async function skipStep(key: string, skip: boolean) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  if (!KEYS.includes(key)) return;
  const { startSkipped } = await db.company.findUniqueOrThrow({ where: { id: companyId }, select: { startSkipped: true } });
  await db.company.update({ where: { id: companyId }, data: { startSkipped: skip ? [...new Set([...startSkipped, key])] : startSkipped.filter((k) => k !== key) } });
  revalidatePath("/dashboard/start");
}

export async function closeStart() {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  await db.company.update({ where: { id: companyId }, data: { startClosedAt: new Date() } });
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function reopenStart() {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  await db.company.update({ where: { id: companyId }, data: { startClosedAt: null, startSkipped: [] } });
  revalidatePath("/dashboard/start");
}
