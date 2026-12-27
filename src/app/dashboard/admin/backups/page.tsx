import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/dal";
import { isPlatformAdmin } from "@/lib/platform-admin";
import { backUpNow } from "@/lib/actions/backups";
import { listBackups, missingBackupSettings, type StoredBackup } from "@/lib/backup";
import { formatDateTime, formatFileSize } from "@/lib/utils";
import { Notice, PageFrame, Panel, strong } from "@/components/finance/frame";
import { buttonStyles } from "@/components/ui-dark/button";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { Download, ShieldCheck } from "@/components/ui/icons";

export const metadata = { title: "Backups" };

const RESULT = {
  made: { tone: "good", text: "Backup made. It was opened again and every row is there." },
  busy: { tone: "info", text: "A backup is being made at this moment. Look again in a minute." },
  failed: { tone: "bad", text: "The backup didn't work. The reason is on the Errors page." },
} as const;

const TWO_DAYS = 48 * 3_600_000;
const isLate = (at: Date) => Date.now() - at.getTime() > TWO_DAYS;

export default async function BackupsPage({ searchParams }: { searchParams: Promise<{ result?: string }> }) {
  const user = await getCurrentUser();
  if (!isPlatformAdmin(user.email)) notFound();
  const result = RESULT[(await searchParams).result as keyof typeof RESULT];
  const missing = missingBackupSettings();
  let list: StoredBackup[] = [];
  let unreachable = false;
  if (missing.length === 0) {
    try {
      list = await listBackups();
    } catch (err) {
      console.error("[backup] can't list:", err);
      unreachable = true;
    }
  }

  return (
    <PageFrame
      title="Backups"
      lead="Every day a copy of all companies' data goes to a separate storage. It is locked before it leaves, and opened again to make sure nothing is missing."
      actions={
        missing.length === 0 && (
          <form action={backUpNow}>
            <SubmitButton pendingText="Making a backup...">Back up now</SubmitButton>
          </form>
        )
      }
    >
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
      {missing.length > 0 && (
        <Notice tone="warn">
          Backups are off. Give the server a storage and a key first. Still missing: {missing.join(", ")}.
        </Notice>
      )}
      {unreachable && <Notice tone="bad">The backup storage can&apos;t be reached. Check its address and keys on the server.</Notice>}
      {list[0] && isLate(list[0].at) && <Notice tone="bad">The last backup is from {formatDateTime(list[0].at)}. There should be one every day.</Notice>}

      <Panel>
        {list.length === 0 ? (
          <EmptyState icon={ShieldCheck} title="No backups yet" description={missing.length > 0 ? "They start by themselves once the settings are there." : "The first one is made within 15 minutes."} />
        ) : (
          <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
            {list.map((b) => (
              <li key={b.name} className="flex items-center justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className={`text-sm ${strong}`}>{formatDateTime(b.at)}</p>
                  <p className="text-sm text-slate-400 light:text-slate-500">{formatFileSize(b.size)}</p>
                </div>
                <a href={`/api/admin/backups/${b.name.slice("aibos/".length)}`} className={buttonStyles("ghost")} aria-label={`Download the backup of ${formatDateTime(b.at)}`}>
                  <Download className="h-4 w-4" />
                  Download
                </a>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <p className="mt-4 text-sm text-slate-400 light:text-slate-500">All of the last 30 days are kept, and the first of each month for a year. A downloaded file opens only with the backup key.</p>
    </PageFrame>
  );
}
