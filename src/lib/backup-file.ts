import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { appendFile, open, stat, writeFile } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import type { Client } from "pg";
import { from as copyFrom, to as copyTo } from "pg-copy-streams";

/* One backup file: every table as PostgreSQL's own COPY text, squeezed, then
   locked with AES-256-GCM, which also shows if even one letter was changed.
   Used by lib/backup.ts and by scripts/restore-backup.ts.

   File:   AIBOSBK1 | salt 16 | iv 12 | locked data | tag 16
   Inside: a line of JSON about the backup; per table a line of JSON, its rows
           and a line "\.", which can't be a row; a last line with the counts. */

const MAGIC = Buffer.from("AIBOSBK1");
const HEAD = MAGIC.length + 28;
const TAG = 16;
const END = Buffer.from("\\.");

export type BackupInfo = { madeAt: string; migration: string | null; rows: Record<string, number> };
type TableLine = { table: string; columns: string[] };

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;
const lock = (key: string, salt: Buffer) => scryptSync(key, salt, 32);

/** Every table with its columns; the ones the database works out itself are left out. */
async function tablesOf(client: Client): Promise<TableLine[]> {
  const { rows } = await client.query<{ table: string; columns: string[] }>(`
    SELECT c.table_name AS "table", array_agg(c.column_name::text ORDER BY c.ordinal_position) AS columns
    FROM information_schema.columns c JOIN information_schema.tables t USING (table_schema, table_name)
    WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND c.is_generated = 'NEVER' AND c.table_name <> '_prisma_migrations'
    GROUP BY 1 ORDER BY 1`);
  return rows;
}

async function lastMigration(client: Client): Promise<string | null> {
  const { rows } = await client.query<{ there: string | null }>(`SELECT to_regclass('public._prisma_migrations')::text AS there`);
  if (!rows[0].there) return null;
  const last = await client.query<{ migration_name: string }>(`SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name DESC LIMIT 1`);
  return last.rows[0]?.migration_name ?? null;
}

/** Writes the whole database, as it is at this one moment, to a locked file. */
export async function writeBackup(client: Client, key: string, file: string, now = new Date()): Promise<BackupInfo> {
  await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  try {
    const info: BackupInfo = { madeAt: now.toISOString(), migration: await lastMigration(client), rows: {} };
    const tables = await tablesOf(client);
    async function* content() {
      yield Buffer.from(JSON.stringify({ aibos: 1, madeAt: info.madeAt, migration: info.migration }) + "\n");
      for (const t of tables) {
        yield Buffer.from(JSON.stringify(t) + "\n");
        const copy = client.query(copyTo(`COPY ${quote(t.table)} (${t.columns.map(quote).join(", ")}) TO STDOUT`));
        for await (const chunk of copy) yield chunk as Buffer;
        info.rows[t.table] = copy.rowCount ?? 0;
        yield Buffer.from("\\.\n");
      }
      yield Buffer.from(JSON.stringify({ end: true, rows: info.rows }) + "\n");
    }
    const salt = randomBytes(16);
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", lock(key, salt), iv);
    await writeFile(file, Buffer.concat([MAGIC, salt, iv]), { mode: 0o600 });
    await pipeline(Readable.from(content()), createGzip({ level: 6 }), cipher, createWriteStream(file, { flags: "a" }));
    await appendFile(file, cipher.getAuthTag());
    return info;
  } finally {
    await client.query("ROLLBACK");
  }
}

/** Opens a locked file and hands over its lines, one table after the other. */
async function* lines(file: string, key: string): AsyncGenerator<Buffer> {
  const { size } = await stat(file);
  const handle = await open(file, "r");
  const head = Buffer.alloc(HEAD);
  const tag = Buffer.alloc(TAG);
  try {
    if (size < HEAD + TAG) throw new Error("This is not an AIBOS backup.");
    await handle.read(head, 0, HEAD, 0);
    await handle.read(tag, 0, TAG, size - TAG);
  } finally {
    await handle.close();
  }
  if (!head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("This is not an AIBOS backup.");
  const decipher = createDecipheriv("aes-256-gcm", lock(key, head.subarray(8, 24)), head.subarray(24, 36));
  decipher.setAuthTag(tag);
  const out = createGunzip();
  const source = createReadStream(file, { start: HEAD, end: size - TAG - 1 });
  const done = pipeline(source, decipher, out);
  done.catch(() => {}); // told below
  let rest: Buffer[] = [];
  try {
    for await (const chunk of out as AsyncIterable<Buffer>) {
      let from = 0;
      for (let at = chunk.indexOf(10); at !== -1; at = chunk.indexOf(10, from)) {
        yield Buffer.concat([...rest, chunk.subarray(from, at)]);
        rest = [];
        from = at + 1;
      }
      if (from < chunk.length) rest.push(chunk.subarray(from));
    }
    await done;
  } catch {
    throw new Error("The backup can't be opened: the key is wrong or the file is damaged.");
  }
}

/** Reads a whole file, giving each table to `each`; fails unless it is complete. */
async function readBackup(file: string, key: string, each?: (t: TableLine, rows: AsyncGenerator<Buffer>) => Promise<void>): Promise<BackupInfo> {
  const all = lines(file, key);
  const next = async () => {
    const { value, done } = await all.next();
    if (done) throw new Error("The backup stops before its end.");
    return value;
  };
  const first = JSON.parse((await next()).toString()) as { aibos: number; madeAt: string; migration: string | null };
  if (first.aibos !== 1) throw new Error("This backup was made by a newer AIBOS.");
  const rows: Record<string, number> = {};
  for (;;) {
    const line = JSON.parse((await next()).toString()) as TableLine | { end: true; rows: Record<string, number> };
    if ("end" in line) {
      const wrong = Object.keys({ ...line.rows, ...rows }).filter((t) => line.rows[t] !== rows[t]);
      if (wrong.length > 0) throw new Error(`Rows are missing in ${wrong.join(", ")}.`);
      // Past the last line, so the lock's own check has run as well.
      if (!(await all.next()).done) throw new Error("There is more in the file than there should be.");
      return { madeAt: first.madeAt, migration: first.migration, rows };
    }
    let count = 0;
    const table = async function* () {
      for (let row = await next(); !row.equals(END); row = await next()) {
        count++;
        yield row;
      }
    };
    const content = table();
    if (each) await each(line, content);
    else for await (const _row of content) void _row;
    rows[line.table] = count;
  }
}

/** Opens the file and counts every row, without touching a database. */
export const checkBackup = (file: string, key: string) => readBackup(file, key);

/** Puts a backup into an empty database that has the tables already
 * (prisma migrate deploy). All of it, or nothing. */
export async function restoreBackup(client: Client, key: string, file: string): Promise<BackupInfo> {
  const here = new Map((await tablesOf(client)).map((t) => [t.table, t.columns]));
  if (here.size === 0) throw new Error("The database has no tables yet. Run: npx prisma migrate deploy");
  for (const table of here.keys()) {
    const { rows } = await client.query(`SELECT 1 FROM ${quote(table)} LIMIT 1`);
    // Never over existing data: a wrong address here would destroy a company.
    if (rows.length > 0) throw new Error(`The database is not empty (${table}). Restore into a new one.`);
  }
  await client.query("BEGIN");
  try {
    // The database's own rules and log stand aside, for this transaction only.
    await client.query("SET LOCAL session_replication_role = replica").catch(() => {
      throw new Error("Restoring needs the database's main user (postgres), not one with fewer rights.");
    });
    const info = await readBackup(file, key, async (t, content) => {
      const columns = here.get(t.table);
      if (!columns) throw new Error(`The database has no table ${t.table}. Use the AIBOS version the backup was made with.`);
      const unknown = t.columns.filter((c) => !columns.includes(c));
      if (unknown.length > 0) throw new Error(`${t.table} has no ${unknown.join(", ")}. Use the AIBOS version the backup was made with.`);
      const newline = Buffer.from("\n");
      async function* rows() {
        for await (const row of content) yield Buffer.concat([row, newline]);
      }
      await pipeline(Readable.from(rows()), client.query(copyFrom(`COPY ${quote(t.table)} (${t.columns.map(quote).join(", ")}) FROM STDIN`)));
    });
    // Numbers the database hands out itself go on after the highest one used.
    const { rows: counters } = await client.query<{ table: string; column: string; seq: string }>(`
      SELECT c.table_name AS "table", c.column_name AS "column", pg_get_serial_sequence(quote_ident(c.table_name), c.column_name) AS seq
      FROM information_schema.columns c WHERE c.table_schema = 'public' AND pg_get_serial_sequence(quote_ident(c.table_name), c.column_name) IS NOT NULL`);
    for (const c of counters) await client.query(`SELECT setval($1::regclass, COALESCE((SELECT max(${quote(c.column)}) FROM ${quote(c.table)}), 0) + 1, false)`, [c.seq]);
    await client.query("COMMIT");
    return info;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  }
}
