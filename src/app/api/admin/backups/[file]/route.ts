import { requirePlatformAdmin } from "@/lib/platform-admin";
import { logEvent } from "@/lib/audit";
import { openBackup } from "@/lib/backup";
import { backupTime } from "@/lib/backup-rules";

/** A backup to keep somewhere of your own. It stays locked with BACKUP_KEY. */
export async function GET(_request: Request, { params }: { params: Promise<{ file: string }> }) {
  const user = await requirePlatformAdmin();
  const { file } = await params;
  if (!backupTime(`aibos/${file}`)) return new Response("Not found", { status: 404 });
  const stored = await openBackup(`aibos/${file}`).catch(() => null);
  if (!stored) return new Response("That backup could not be read.", { status: 404 });
  await logEvent("EXPORT", user, `Backup of all companies, ${file}`);
  return new Response(stored.body, {
    headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${file}"`, "Cache-Control": "private, no-store" },
  });
}
