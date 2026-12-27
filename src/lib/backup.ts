import "server-only";
import { randomUUID } from "node:crypto";
import { createWriteStream, openAsBlob } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { AwsClient } from "aws4fetch";
import { Client } from "pg";
import { checkBackup, writeBackup } from "@/lib/backup-file";
import { backupDue, backupName, backupsToRemove, backupTime } from "@/lib/backup-rules";

/* A copy of the whole database every day, somewhere else. It is locked
   before it leaves, so whoever runs the storage can't read it, and read back
   afterwards: a backup counts only once it has been opened again and every
   row is there. */

const NEEDED = ["BACKUP_KEY", "BACKUP_ENDPOINT", "BACKUP_BUCKET", "BACKUP_ACCESS_KEY_ID", "BACKUP_SECRET_ACCESS_KEY"] as const;

/** The settings still missing; empty when backups are on. */
export const missingBackupSettings = () => NEEDED.filter((n) => !process.env[n]?.trim());

function store() {
  const get = (n: string) => process.env[n]!.trim();
  const aws = new AwsClient({ accessKeyId: get("BACKUP_ACCESS_KEY_ID"), secretAccessKey: get("BACKUP_SECRET_ACCESS_KEY"), region: process.env.BACKUP_REGION?.trim() || "auto", service: "s3", retries: 3 });
  const url = new URL(get("BACKUP_ENDPOINT"));
  if (process.env.BACKUP_PATH_STYLE === "1") url.pathname = `/${get("BACKUP_BUCKET")}/`;
  else url.hostname = `${get("BACKUP_BUCKET")}.${url.hostname}`;
  return async (path: string, init: RequestInit = {}) => {
    const res = await aws.fetch(new URL(path, url).toString(), { ...init, headers: { "x-amz-content-sha256": "UNSIGNED-PAYLOAD", ...init.headers } });
    if (!res.ok) throw new Error(`The backup storage answered ${res.status}${/<Code>(\w+)/.exec(await res.text())?.[1]?.replace(/^/, " ") ?? ""}`);
    return res;
  };
}

export type StoredBackup = { name: string; at: Date; size: number };

/** What is in the storage, newest first. */
export async function listBackups(): Promise<StoredBackup[]> {
  const call = store();
  const found: StoredBackup[] = [];
  let more: string | undefined;
  do {
    const xml = await (await call(`?list-type=2&prefix=${encodeURIComponent("aibos/")}${more ? `&continuation-token=${encodeURIComponent(more)}` : ""}`)).text();
    for (const [, item] of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const name = /<Key>(.*?)<\/Key>/.exec(item)?.[1] ?? "";
      const at = backupTime(name);
      if (at) found.push({ name, at, size: Number(/<Size>(\d+)/.exec(item)?.[1] ?? 0) });
    }
    more = /<NextContinuationToken>(.*?)<\/NextContinuationToken>/.exec(xml)?.[1];
  } while (more);
  return found.sort((a, b) => b.at.getTime() - a.at.getTime());
}

export const openBackup = async (name: string) => store()(name);

/** Any number that is the same in every running copy of AIBOS. */
const ONE_AT_A_TIME = 715_202_612;

/** Makes one now. Null when another one is being made at this moment. */
export async function makeBackup(now = new Date()): Promise<{ name: string; rows: number } | null> {
  const missing = missingBackupSettings();
  if (missing.length > 0) throw new Error(`Backups are not set up: ${missing.join(", ")}`);
  const key = process.env.BACKUP_KEY!.trim();
  if (key.length < 32) throw new Error("BACKUP_KEY must be at least 32 characters.");
  const call = store();
  const name = backupName(now);
  const file = join(tmpdir(), `aibos-${randomUUID()}`);
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const { rows } = await client.query<{ ok: boolean }>("SELECT pg_try_advisory_lock($1) AS ok", [ONE_AT_A_TIME]);
    if (!rows[0].ok) return null;
    const made = await writeBackup(client, key, file, now);
    await call(name, { method: "PUT", body: await openAsBlob(file), headers: { "content-type": "application/octet-stream" } });
    // From the storage back again, opened and counted.
    const back = await call(name);
    await pipeline(Readable.fromWeb(back.body as Parameters<typeof Readable.fromWeb>[0]), createWriteStream(`${file}.back`, { mode: 0o600 }));
    const seen = await checkBackup(`${file}.back`, key);
    const total = (r: Record<string, number>) => Object.values(r).reduce((n, c) => n + c, 0);
    if (total(seen.rows) !== total(made.rows)) throw new Error("The stored backup has a different number of rows than the database.");
    for (const old of backupsToRemove((await listBackups()).map((b) => b.name), now)) await call(old, { method: "DELETE" });
    return { name, rows: total(made.rows) };
  } finally {
    await client.end().catch(() => {});
    await Promise.all([rm(file, { force: true }), rm(`${file}.back`, { force: true })]);
  }
}

/** Called every 15 minutes (instrumentation.ts); does something once a day. */
export async function backupIfDue(now = new Date()) {
  if (missingBackupSettings().length > 0) return null;
  if (!backupDue((await listBackups()).map((b) => b.name), now)) return null;
  return makeBackup(now);
}
