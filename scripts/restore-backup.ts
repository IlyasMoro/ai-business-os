/* Puts a backup into a new, empty database, or only checks the file.

   Check:    BACKUP_KEY=... npx tsx scripts/restore-backup.ts file.aibos --check
   Restore:  DATABASE_URL=<new empty database> npx prisma migrate deploy
             DATABASE_URL=<the same> BACKUP_KEY=... npx tsx scripts/restore-backup.ts file.aibos

   It refuses a database that already has anything in it. AIBOS itself also
   needs the JWT_SECRET it had before, or phone codes and the audit log's seal
   no longer fit. */
import { Client } from "pg";
import { checkBackup, restoreBackup } from "../src/lib/backup-file";

async function main() {
  const [file, option] = process.argv.slice(2);
  const key = process.env.BACKUP_KEY?.trim();
  if (!file || !key) throw new Error("Use: BACKUP_KEY=... npx tsx scripts/restore-backup.ts <file> [--check]");
  const total = (rows: Record<string, number>) => Object.values(rows).reduce((n, c) => n + c, 0);
  if (option === "--check") {
    const info = await checkBackup(file, key);
    console.log(`Good. Made ${info.madeAt}, ${total(info.rows)} rows in ${Object.keys(info.rows).length} tables, version ${info.migration ?? "unknown"}.`);
    return;
  }
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const info = await restoreBackup(client, key, file);
    console.log(`Restored ${total(info.rows)} rows from ${info.madeAt}.`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
