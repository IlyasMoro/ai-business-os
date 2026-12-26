import "server-only";
import { createHmac } from "crypto";
import { db } from "@/lib/db";
import type { ChangeLog } from "@/generated/prisma/client";

/* The seal on the audit log. Every so often the new lines are run through a
   keyed hash together with the seal before. Someone with a copy of the
   database password could switch off the database's own protection, but not
   make a matching seal: the key is not in the database. */

const BATCH = 2000;
/** Lines younger than this wait, so a change still being saved isn't missed. */
const SETTLE_MS = 2 * 60 * 1000;

function sealOf(previous: string, rows: ChangeLog[]): string {
  // AUDIT_SEAL_KEY: set it to the old JWT_SECRET if that one is ever replaced.
  const secret = process.env.AUDIT_SEAL_KEY || process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET environment variable is not set");
  const mac = createHmac("sha256", `aibos audit seal v1:${secret}`).update(previous);
  for (const r of rows) {
    mac.update(JSON.stringify([r.id, r.at.toISOString(), r.companyId, r.userId, r.userName, r.ip, r.device, r.action, r.entity, r.entityId, r.label, r.before, r.after]));
  }
  return mac.digest("hex");
}

export async function sealAuditLog(now = new Date()) {
  const settled = new Date(now.getTime() - SETTLE_MS);
  const companies = await db.changeLog.findMany({ where: { companyId: { not: null }, at: { gte: new Date(now.getTime() - 3 * 86_400_000), lt: settled } }, distinct: ["companyId"], select: { companyId: true } });
  for (const { companyId } of companies) {
    if (!companyId) continue;
    // Two people saving at once can finish out of order. Nothing from the
    // first unsettled line on is sealed, or a late one could be skipped.
    const fresh = await db.changeLog.findFirst({ where: { companyId, at: { gte: settled } }, orderBy: { id: "asc" }, select: { id: true } });
    let last = await db.auditSeal.findFirst({ where: { companyId }, orderBy: { id: "desc" } });
    for (;;) {
      const rows: ChangeLog[] = await db.changeLog.findMany({ where: { companyId, id: { gt: last?.toId ?? 0, ...(fresh ? { lt: fresh.id } : {}) } }, orderBy: { id: "asc" }, take: BATCH });
      if (rows.length === 0) break;
      last = await db.auditSeal.create({ data: { companyId, fromId: rows[0].id, toId: rows[rows.length - 1].id, rows: rows.length, hash: sealOf(last?.hash ?? "", rows) } });
      if (rows.length < BATCH) break;
    }
  }
}

export type SealCheck = { ok: true; lines: number; until: Date | null } | { ok: false; from: Date; to: Date };

/** Recalculates every seal of a company and compares. */
export async function checkAuditSeals(companyId: string): Promise<SealCheck> {
  const seals = await db.auditSeal.findMany({ where: { companyId }, orderBy: { id: "asc" } });
  let previous = "";
  let after = 0;
  let lines = 0;
  for (const [i, s] of seals.entries()) {
    const rows = await db.changeLog.findMany({ where: { companyId, id: { gt: after, lte: s.toId } }, orderBy: { id: "asc" } });
    if (rows.length !== s.rows || sealOf(previous, rows) !== s.hash) {
      return { ok: false, from: seals[i - 1]?.createdAt ?? rows[0]?.at ?? s.createdAt, to: s.createdAt };
    }
    previous = s.hash;
    after = s.toId;
    lines += rows.length;
  }
  return { ok: true, lines, until: seals.at(-1)?.createdAt ?? null };
}
