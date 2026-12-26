import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { checkAuditSeals } from "@/lib/audit-seal";
import { logWhere, namesIn, readLogFilter } from "@/lib/audit-log";
import { ACTIONS, describeChange, entityHref, entityName } from "@/lib/audit-words";
import { formatDate, formatDateTime } from "@/lib/utils";
import { SecurityHead } from "@/components/security/security-head";
import { Badge, type Tone } from "@/components/ui-dark/badge";
import { Button, buttonStyles } from "@/components/ui-dark/button";
import { Card, CardContent } from "@/components/ui-dark/card";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { Input, Select } from "@/components/ui-dark/input";
import { Pagination } from "@/components/ui/pagination";
import { Download, Search } from "@/components/ui/icons";

export const metadata = { title: "Audit log" };

const PER_PAGE = 50;
const SHOWN = 6;
const TONE: Record<string, Tone> = { CREATE: "green", UPDATE: "blue", DELETE: "red", LOGIN: "slate", LOGIN_FAILED: "yellow", LOGIN_LOCKED: "red", EXPORT: "purple" };

/** Every change in the company: who, when, from where, and old and new. */
export default async function AuditLogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await requireRole(["OWNER"]);
  const { companyId } = session;
  const params = await searchParams;
  const filter = readLogFilter(params);
  const where = logWhere(companyId, filter);
  const page = Math.max(1, Math.floor(Number(params.page)) || 1);

  const [total, rows, users, entities, seal] = await Promise.all([
    db.changeLog.count({ where }),
    db.changeLog.findMany({ where, orderBy: { id: "desc" }, skip: (page - 1) * PER_PAGE, take: PER_PAGE }),
    // From the log itself, so people who left can still be found.
    db.changeLog.findMany({ where: { companyId, userId: { not: null } }, distinct: ["userId"], orderBy: { id: "desc" }, select: { userId: true, userName: true } }),
    db.changeLog.findMany({ where: { companyId }, distinct: ["entity"], select: { entity: true } }),
    params.check ? checkAuditSeals(companyId) : null,
  ]);
  const names = await namesIn(companyId, rows);
  const query = Object.fromEntries(Object.entries(filter).filter(([, v]) => v)) as Record<string, string>;
  const qs = new URLSearchParams(query).toString();
  const filtered = qs !== "";

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="page-settings">
        <SecurityHead
          view="log"
          action={
            // A plain link: this is a file, not a page.
            <a href={`/api/export/audit-log${qs ? `?${qs}` : ""}`} className={buttonStyles("secondary")}>
              <Download className="h-4 w-4" />
              Export CSV
            </a>
          }
        >
          Every change is written down by the database itself, with the old and the new value. Nobody can edit or delete a line in AIBOS, not even you.
        </SecurityHead>

        {seal && (
          <p
            role="status"
            className={`mt-5 rounded-md border px-4 py-3 text-sm ${seal.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 light:text-emerald-700" : "border-red-500/30 bg-red-500/10 text-red-400 light:text-red-700"}`}
          >
            {!seal.ok
              ? `The log was changed from outside AIBOS. Lines saved between ${formatDateTime(seal.from)} and ${formatDateTime(seal.to)} no longer match their seal.`
              : seal.until
                ? `Checked ${seal.lines.toLocaleString("en-US")} sealed lines, up to ${formatDateTime(seal.until)}. Nothing was changed or removed.`
                : "The first lines are sealed within 15 minutes. Check again after that."}
          </p>
        )}

        <form key={qs} method="GET" className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-4">
          <div className="col-span-2">
            <Input name="q" type="search" autoComplete="off" aria-label="Search the log" placeholder="Invoice number, product, person..." defaultValue={filter.q} />
          </div>
          <Select name="user" aria-label="Person" defaultValue={filter.user ?? ""}>
            <option value="">Everyone</option>
            {users.map((u) => (
              <option key={u.userId} value={u.userId!}>
                {u.userName ?? "Someone"}
              </option>
            ))}
            <option value="system">AIBOS itself</option>
          </Select>
          <Select name="action" aria-label="What happened" defaultValue={filter.action ?? ""}>
            <option value="">Everything that happened</option>
            {Object.entries(ACTIONS)
              .filter(([k]) => k !== "LOGIN_LOCKED")
              .map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
          </Select>
          <Select name="entity" aria-label="Kind of record" defaultValue={filter.entity ?? ""}>
            <option value="">All records</option>
            {entities
              .map((e) => [e.entity, entityName(e.entity)])
              .sort((a, b) => a[1].localeCompare(b[1]))
              .map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
          </Select>
          <Input type="date" name="from" aria-label="From" defaultValue={filter.from} />
          <Input type="date" name="to" aria-label="To" defaultValue={filter.to} />
          <div className="flex gap-2">
            <Button type="submit" variant="secondary" className="flex-1">
              Show
            </Button>
            {filtered && (
              <Link href="/dashboard/security/log" className={buttonStyles("ghost")}>
                Clear
              </Link>
            )}
          </div>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400 light:text-slate-500">
          <span>
            {total.toLocaleString("en-US")} {total === 1 ? "line" : "lines"}
            {filter.record && " about one record"}
          </span>
          <Link href={`/dashboard/security/log?check=1${qs ? `&${qs}` : ""}`} prefetch={false} className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
            Check that nothing was tampered with
          </Link>
        </div>

        <Card className="mt-3">
          <CardContent className="p-0">
            {rows.length === 0 ? (
              <EmptyState
                icon={Search}
                title={filtered ? "No lines match" : "Nothing recorded yet"}
                description={filtered ? "Try fewer filters or a longer period." : "From now on, every change in your company appears here."}
              />
            ) : (
              <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
                {rows.map((r) => {
                  const changes = describeChange(r, names);
                  const href = r.action === "DELETE" ? null : entityHref(r.entity, r.entityId);
                  const title = r.label ?? entityName(r.entity);
                  const line = (c: (typeof changes)[number]) => (
                    <div key={c.field} className="flex flex-wrap gap-x-2">
                      <dt className="text-slate-500">{c.field}</dt>
                      <dd className="min-w-0 break-words text-slate-300 light:text-slate-700">
                        {c.from !== undefined && c.to !== undefined ? (
                          <>
                            <span className="text-slate-500 line-through">{c.from}</span> <span aria-label="became">→</span> {c.to}
                          </>
                        ) : (
                          (c.to ?? c.from)
                        )}
                      </dd>
                    </div>
                  );
                  return (
                    <li key={r.id} className="px-5 py-4">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Badge tone={TONE[r.action]}>{ACTIONS[r.action] ?? r.action}</Badge>
                        <span className="min-w-0 break-words font-medium text-slate-50 light:text-slate-900">
                          {href ? (
                            <Link href={href} className="hover:text-blue-400">
                              {title}
                            </Link>
                          ) : (
                            title
                          )}
                        </span>
                        {r.label && r.entity !== "Export" && !r.action.startsWith("LOGIN") && <span className="text-sm text-slate-500">{entityName(r.entity)}</span>}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {r.userName ?? "AIBOS itself"}, {formatDateTime(r.at)}
                        {r.device && `, ${r.device}`}
                        {r.ip && `, ${r.ip}`}
                        {r.entityId && r.entity !== "User" && !filter.record && (
                          <>
                            {" "}
                            <Link href={`/dashboard/security/log?record=${r.entityId}`} prefetch={false} className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
                              Full history
                            </Link>
                          </>
                        )}
                      </p>
                      {changes.length > 0 && (
                        <dl className="mt-2 space-y-1 text-sm">
                          {changes.slice(0, SHOWN).map(line)}
                          {changes.length > SHOWN && (
                            <details>
                              <summary className="cursor-pointer text-slate-500 hover:text-slate-300 light:hover:text-slate-700">{changes.length - SHOWN} more</summary>
                              <div className="mt-1 space-y-1">{changes.slice(SHOWN).map(line)}</div>
                            </details>
                          )}
                        </dl>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
            <Pagination page={page} totalPages={Math.ceil(total / PER_PAGE)} basePath="/dashboard/security/log" query={query} />
          </CardContent>
        </Card>
        {!filtered && page === 1 && total < PER_PAGE && rows.length > 0 && (
          <p className="mt-3 text-sm text-slate-500">The full log starts on {formatDate(rows[rows.length - 1].at)}. Older activity is under Reports.</p>
        )}
      </div>
    </div>
  );
}
