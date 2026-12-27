"use server";

import { redirect } from "next/navigation";
import { logEvent } from "@/lib/audit";
import { makeBackup } from "@/lib/backup";
import { reportError } from "@/lib/error-alarm";
import { requirePlatformAdmin } from "@/lib/platform-admin";

export async function backUpNow() {
  const user = await requirePlatformAdmin();
  let result = "busy";
  try {
    const made = await makeBackup();
    if (made) {
      result = "made";
      await logEvent("EXPORT", user, "Backup of all companies to the backup storage");
    }
  } catch (err) {
    console.error("[backup] failed:", err);
    await reportError("background", err, { place: "Backup" });
    result = "failed";
  }
  redirect(`/dashboard/admin/backups?result=${result}`);
}
