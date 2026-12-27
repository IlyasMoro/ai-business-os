import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { canOpenModule } from "@/lib/role-access";
import { startSteps, type StartStep } from "@/lib/start-steps";
import { closeStart, reopenStart, skipStep } from "@/lib/actions/start";
import { InstallApp } from "@/components/offline/install-button";
import { PageFrame, Panel, strong } from "@/components/finance/frame";
import { buttonStyles } from "@/components/ui-dark/button";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { Check } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export const metadata = { title: "First steps" };

function Dot({ step, n, now }: { step: StartStep; n: number; now: boolean }) {
  return (
    <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold tabular-nums", step.done ? "border-emerald-500 bg-emerald-500 text-white" : now ? "border-cyan-400 text-cyan-300 light:text-cyan-800" : "border-white/20 text-slate-400 light:border-slate-300 light:text-slate-600")}>
      {step.done ? <Check aria-label="Done" strokeWidth={3} className="h-3.5 w-3.5" /> : n}
    </span>
  );
}

/** Leads a new company through its first day, one step at a time. */
export default async function StartPage() {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const { companyId } = session;
  const [{ steps, closed }, company] = await Promise.all([startSteps(companyId, (m) => canOpenModule(session, m)), db.company.findUniqueOrThrow({ where: { id: companyId }, select: { name: true } })]);
  const count = steps.filter((s) => !s.skipped);
  const done = count.filter((s) => s.done).length;
  const current = steps.find((s) => !s.done && !s.skipped);
  const left = count.filter((s) => !s.done).reduce((m, s) => m + s.minutes, 0);

  if (closed)
    return (
      <PageFrame narrow title="First steps" lead="You closed this list.">
        <form action={reopenStart} className="mt-6">
          <SubmitButton variant="secondary" pendingText="Opening...">
            Open it again
          </SubmitButton>
        </form>
      </PageFrame>
    );

  return (
    <PageFrame
      narrow
      title={done === 0 ? `Welcome, ${company.name}` : current ? "Your first steps" : "You are ready"}
      lead={current ? `About ${left} minutes in all. Do it in one go or come back later, everything is saved.` : "Everything is in. AIBOS works with your own figures from now on."}
      actions={
        <Link href="/dashboard" className={buttonStyles("ghost")}>
          Go to Home
        </Link>
      }
    >
      <div className="mt-6">
        <div className="flex justify-between text-sm text-slate-400 light:text-slate-600">
          <span>
            {done} of {count.length} done
          </span>
        </div>
        <div role="progressbar" aria-label="First steps" aria-valuemin={0} aria-valuemax={count.length} aria-valuenow={done} className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10 light:bg-slate-200">
          <div className="h-full rounded-full bg-emerald-500" style={{ width: `${count.length ? (done / count.length) * 100 : 100}%` }} />
        </div>
      </div>
      <Panel>
        <ol className="divide-y divide-white/[0.06] light:divide-slate-200">
          {steps.map((s, i) => {
            const now = s === current;
            return (
              <li key={s.key} className={cn("flex gap-4 px-5 py-4", now && "bg-cyan-400/[0.05]")}>
                <Dot step={s} n={i + 1} now={now} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <h2 className={cn("text-sm", s.done || s.skipped ? "font-medium text-slate-400 light:text-slate-600" : strong)}>{s.title}</h2>
                    {s.done ? (
                      <span className="text-sm text-emerald-300 light:text-emerald-700">{s.result ?? "Done"}</span>
                    ) : s.skipped ? (
                      <form action={skipStep.bind(null, s.key, false)}>
                        <button type="submit" className="text-sm font-medium text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
                          Do it after all
                        </button>
                      </form>
                    ) : (
                      !now && (
                        <Link href={s.actions[0].href} className="text-sm font-medium text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
                          {s.actions[0].label}
                        </Link>
                      )
                    )}
                  </div>
                  {now && (
                    <>
                      <p className="mt-1 text-sm text-slate-400 light:text-slate-600">{s.why}</p>
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        {s.actions.map((a, n) => (
                          <Link key={a.href} href={a.href} className={buttonStyles(n === 0 ? "primary" : "secondary")}>
                            {a.label}
                          </Link>
                        ))}
                        <form action={skipStep.bind(null, s.key, true)}>
                          <SubmitButton variant="ghost" pendingText="Skipping...">
                            Not needed
                          </SubmitButton>
                        </form>
                      </div>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </Panel>
      <Panel className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className={`text-sm ${strong}`}>AIBOS on your phone</h2>
          <p className="mt-1 max-w-md text-sm text-slate-400 light:text-slate-600">Put it on your home screen like any other app. Scanning and deliveries keep working without internet.</p>
        </div>
        <InstallApp />
      </Panel>
      {!current && (
        <form action={closeStart} className="mt-6">
          <SubmitButton pendingText="Closing...">Finish</SubmitButton>
        </form>
      )}
    </PageFrame>
  );
}
