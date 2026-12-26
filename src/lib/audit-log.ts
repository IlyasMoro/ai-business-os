import "server-only";
import { db } from "@/lib/db";
import type { ChangeLog, Prisma } from "@/generated/prisma/client";
import { ACTIONS, LINKS } from "@/lib/audit-words";

export type LogFilter = { q?: string; user?: string; action?: string; entity?: string; from?: string; to?: string; day?: string; record?: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** Start of a day in South Africa (always UTC+2). */
const startOf = (day: string | undefined) => {
  if (!day || !DATE.test(day)) return null;
  const d = new Date(`${day}T00:00:00+02:00`);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** Reads the filter from the address; repeated or empty ones are ignored. */
export function readLogFilter(params: Record<string, string | string[] | undefined>): LogFilter {
  const one = (k: string) => (typeof params[k] === "string" && params[k] ? (params[k] as string).slice(0, 200) : undefined);
  return { q: one("q")?.trim(), user: one("user"), action: one("action"), entity: one("entity"), from: one("day") ?? one("from"), to: one("day") ?? one("to"), record: one("record") };
}

export function logWhere(companyId: string, f: LogFilter): Prisma.ChangeLogWhereInput {
  const from = startOf(f.from);
  const to = startOf(f.to);
  return {
    companyId,
    ...(f.user && { userId: f.user === "system" ? null : f.user }),
    ...(f.action && f.action in ACTIONS && { action: f.action === "LOGIN_FAILED" ? { in: ["LOGIN_FAILED", "LOGIN_LOCKED"] } : f.action }),
    ...(f.entity && { entity: f.entity }),
    ...(f.record && { entityId: f.record }),
    ...((from || to) && { at: { ...(from && { gte: from }), ...(to && { lt: new Date(to.getTime() + 86_400_000) }) } }),
    ...(f.q && {
      OR: [
        { label: { contains: f.q, mode: "insensitive" } },
        { userName: { contains: f.q, mode: "insensitive" } },
        { ip: { startsWith: f.q } },
      ],
    }),
  };
}

/** The names behind the ids in these lines. Ids are unique across tables. */
export async function namesIn(companyId: string, rows: Pick<ChangeLog, "before" | "after">[]): Promise<Map<string, string>> {
  const ids: Record<string, Set<string>> = {};
  for (const r of rows) {
    for (const side of [r.before, r.after]) {
      for (const [k, v] of Object.entries((side ?? {}) as Record<string, unknown>)) {
        if (LINKS[k] && typeof v === "string") (ids[LINKS[k]] ??= new Set()).add(v);
      }
    }
  }
  const find = (kind: string) => ({ where: { companyId, id: { in: [...(ids[kind] ?? [])] } }, select: { id: true, name: true } as const });
  const lists = await Promise.all([
    ids.customer ? db.customer.findMany(find("customer")) : [],
    ids.supplier ? db.supplier.findMany(find("supplier")) : [],
    ids.product ? db.product.findMany(find("product")) : [],
    ids.employee ? db.employee.findMany(find("employee")) : [],
    ids.branch ? db.branch.findMany(find("branch")) : [],
    ids.user ? db.user.findMany(find("user")) : [],
    ids.project ? db.project.findMany(find("project")) : [],
    ids.companyRole ? db.companyRole.findMany(find("companyRole")) : [],
    ids.costCenter ? db.costCenter.findMany(find("costCenter")) : [],
  ]);
  return new Map(lists.flat().map((x) => [x.id, x.name]));
}
