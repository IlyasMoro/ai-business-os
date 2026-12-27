import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { scanCompany } from "@/lib/fraud-scan";
import { CHECKS, riskByPerson } from "@/lib/fraud-rules";
import { formatDate, formatDateTime } from "@/lib/utils";
import { decideAlert } from "@/lib/actions/security";
import { SecurityHead } from "@/components/security/security-head";
import { Badge, type Tone } from "@/components/ui-dark/badge";
import { buttonStyles } from "@/components/ui-dark/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui-dark/card";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { Input } from "@/components/ui-dark/input";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { ShieldCheck } from "@/components/ui/icons";

export const metadata = { title: "Security" };

const LEVEL: Record<string, { label: string; tone: Tone; order: number }> = {
  HIGH: { label: "Serious", tone: "red", order: 0 },
  MEDIUM: { label: "Check this", tone: "yellow", order: 1 },
  LOW: { label: "Good to know", tone: "slate", order: 2 },
};

const row = "flex flex-col gap-3 border-b border-white/[0.06] py-4 first:pt-0 last:border-0 last:pb-0 light:border-slate-200 lg:flex-row lg:items-start lg:justify-between lg:gap-6";

/** Most warnings listed at once. */
const SHOWN = 50;

/** What looks wrong, for the owner to decide on. */
export default async function SecurityPage() {
  const session = await requireRole(["OWNER"]);
  const { companyId } = session;
  // Always up to date when opened; between visits a timer does the same.
  await scanCompany(companyId);

  const isOpen = { companyId, status: "OPEN" as const };
  const [seriousOpen, otherOpen, openCount, serious, confirmed, cleared, recent] = await Promise.all([
    db.fraudAlert.findMany({ where: { ...isOpen, level: "HIGH" }, orderBy: { createdAt: "desc" }, take: SHOWN }),
    db.fraudAlert.findMany({ where: { ...isOpen, level: { not: "HIGH" } }, orderBy: [{ level: "desc" }, { createdAt: "desc" }], take: SHOWN }),
    db.fraudAlert.count({ where: isOpen }),
    db.fraudAlert.count({ where: { ...isOpen, level: "HIGH" } }),
    db.fraudAlert.findMany({ where: { companyId, status: "CONFIRMED" }, orderBy: { decidedAt: "desc" }, take: 50 }),
    db.fraudAlert.findMany({ where: { companyId, status: "CLEARED" }, orderBy: { decidedAt: "desc" }, take: 20 }),
    db.fraudAlert.findMany({ where: { companyId, status: { not: "CLEARED" } }, select: { userId: true, userName: true, level: true, status: true } }),
  ]);
  // The worst first; "MEDIUM" sorts after "LOW", so descending puts it on top.
  const open = [...seriousOpen, ...otherOpen].slice(0, SHOWN);
  const people = riskByPerson(recent);

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="page-settings">
        <SecurityHead view="watch">
          AIBOS compares everything that happens in your company and shows you what doesn&apos;t look right. A warning is a question, not proof: you decide.
        </SecurityHead>

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>
              {open.length === 0 ? "To look at" : `To look at (${openCount}${serious > 0 ? `, ${serious} serious` : ""})`}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {open.length === 0 ? (
              <EmptyState icon={ShieldCheck} title="Nothing looks wrong" description="The checks run every 15 minutes. Serious warnings also show up in the bell at the top." />
            ) : (
              <ul>
                {open.map((a) => (
                  <li key={a.id} className={row}>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={LEVEL[a.level]?.tone}>{LEVEL[a.level]?.label ?? a.level}</Badge>
                        <span className="text-xs text-slate-500">Found {formatDate(a.createdAt)}</span>
                      </div>
                      <p className="mt-2 font-medium text-slate-50 light:text-slate-900">{a.title}</p>
                      <p className="mt-1 max-w-2xl text-sm text-slate-400 light:text-slate-500">{a.detail}</p>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2">
                      {a.href && (
                        <Link href={a.href} className={buttonStyles("ghost")}>
                          Open
                        </Link>
                      )}
                      <form action={decideAlert.bind(null, a.id, "CLEARED")}>
                        <SubmitButton variant="secondary" pendingText="Saving...">
                          It&apos;s fine
                        </SubmitButton>
                      </form>
                      <form action={decideAlert.bind(null, a.id, "CONFIRMED")}>
                        <SubmitButton variant="danger" pendingText="Saving...">
                          Not right
                        </SubmitButton>
                      </form>
                    </div>
                  </li>
                ))}
                {openCount > open.length && <li className="pt-4 text-sm text-slate-500">{openCount - open.length} more. They move up when you decide on these.</li>}
              </ul>
            )}
          </CardContent>
        </Card>

        {confirmed.length > 0 && (
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Being dealt with ({confirmed.length})</CardTitle>
            </CardHeader>
            <CardContent>
              <ul>
                {confirmed.map((a) => (
                  <li key={a.id} className={row}>
                    <div className="min-w-0">
                      <p className="font-medium text-slate-50 light:text-slate-900">{a.title}</p>
                      <p className="mt-1 max-w-2xl text-sm text-slate-400 light:text-slate-500">{a.detail}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Marked as not right by {a.decidedBy}
                        {a.decidedAt && ` on ${formatDateTime(a.decidedAt)}`}
                      </p>
                    </div>
                    <form action={decideAlert.bind(null, a.id, "CLEARED")} className="flex w-full shrink-0 gap-2 lg:w-96">
                      <Input name="note" aria-label="What was done" placeholder="What was done about it" defaultValue={a.note ?? ""} maxLength={500} required />
                      <SubmitButton variant="secondary" pendingText="Saving...">
                        Solved
                      </SubmitButton>
                    </form>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {people.length > 0 && (
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>People with the most warnings</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-3 text-sm">
                {people.slice(0, 5).map((p) => (
                  <li key={p.userId} className="flex items-center justify-between gap-4">
                    <span className="text-slate-200 light:text-slate-800">
                      {p.name}
                      <span className="text-slate-500">
                        , {p.warnings} {p.warnings === 1 ? "warning" : "warnings"}
                      </span>
                    </span>
                    <Link href={`/dashboard/security/log?user=${p.userId}`} className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
                      See everything they did
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        <Card className="mt-6">
          <CardHeader>
            <CardTitle>What is checked</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-6 sm:grid-cols-2">
              {CHECKS.map((c) => (
                <div key={c.title}>
                  <h3 className="text-sm font-medium text-slate-200 light:text-slate-800">{c.title}</h3>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate-400 light:text-slate-500">
                    {c.items.map((i) => (
                      <li key={i}>{i}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {cleared.length > 0 && (
          <details className="group mt-6">
            <summary className="cursor-pointer text-sm text-slate-400 hover:text-slate-200 light:text-slate-500 light:hover:text-slate-800">Decided earlier ({cleared.length})</summary>
            <ul className="mt-3 divide-y divide-white/[0.06] text-sm light:divide-slate-200">
              {cleared.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="text-slate-300 light:text-slate-700">{a.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {a.note ? `Solved: ${a.note}` : "It's fine"}, by {a.decidedBy}
                      {a.decidedAt && ` on ${formatDateTime(a.decidedAt)}`}
                    </p>
                  </div>
                  <form action={decideAlert.bind(null, a.id, "OPEN")}>
                    <SubmitButton variant="ghost" pendingText="Saving...">
                      Look again
                    </SubmitButton>
                  </form>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}
