"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePlatformAdmin } from "@/lib/platform-admin";

/** Solved: out of the list until it happens again. */
export async function solveError(id: string | null) {
  await requirePlatformAdmin();
  await db.errorReport.updateMany({ where: { solvedAt: null, ...(id && { id }) }, data: { solvedAt: new Date() } });
  revalidatePath("/dashboard", "layout");
}
