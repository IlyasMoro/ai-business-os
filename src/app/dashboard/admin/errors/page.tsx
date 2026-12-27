import Link from "next/link";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/dal";
import { isPlatformAdmin } from "@/lib/platform-admin";
import { db } from "@/lib/db";
import { solveError } from "@/lib/actions/errors";
import { formatDateTime } from "@/lib/utils";
import { PageFrame, Panel, strong } from "@/components/finance/frame";
import { Badge } from "@/components/ui-dark/badge";
import { buttonStyles } from "@/components/ui-dark/button";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { CheckCircle2 } from "@/components/ui/icons";

export const metadata = { title: "Errors" };

const SOURCE = { server: "On the server", browser: "In a browser", background: "In the background" } as Record<string, string>;

export default async function ErrorsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const user = await getCurrentUser();
  if (!isPlatformAdmin(user.email)) notFound();
  const solved = (await searchParams).show === "solved";
  const [list, open] = await Promise.all([db.errorReport.findMany({ where: { solvedAt: solved ? { not: null } : null }, orderBy: { lastAt: "desc" }, take: 100 }), db.errorReport.count({ where: { solvedAt: null } })]);

  return (
    <PageFrame
      title="Errors"
      lead="Everything that broke for someone, counted once per kind. You get told about each new one. Names, emails and numbers of customers are left out."
      actions={
        <>
          <Link href={solved ? "/dashboard/admin/errors" : "/dashboard/admin/errors?show=solved"} className={buttonStyles("ghost")}>
            {solved ? `Open (${open})` : "Solved"}
          </Link>
          {!solved && open > 1 && (
            <form action={solveError.bind(null, null)}>
              <SubmitButton variant="secondary" pendingText="Saving...">
                All solved
              </SubmitButton>
            </form>
          )}
        </>
      }
    >
      <Panel>
        {list.length === 0 ? (
          <EmptyState icon={CheckCircle2} title={solved ? "Nothing solved yet" : "Nothing is broken"} description={solved ? "Errors you mark as solved move here." : "When something breaks for a customer, you see it here and in your email."} />
        ) : (
          <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
            {list.map((e) => (
              <li key={e.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className={`break-words text-sm ${strong}`}>{e.message}</p>
                  <p className="mt-1 break-words text-sm text-slate-400 light:text-slate-500">
                    {SOURCE[e.source] ?? e.source}, {e.place}
                    {e.lastCompany && `, last at ${e.lastCompany}`}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    First {formatDateTime(e.firstAt)}, last {formatDateTime(e.lastAt)}
                  </p>
                  {e.stack && (
                    <details className="mt-2">
                      <summary className="cursor-pointer text-xs text-cyan-300 light:text-cyan-800">For the programmer</summary>
                      <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded-md bg-black/30 p-3 font-mono text-xs text-slate-400 light:bg-slate-100 light:text-slate-600">
                        {e.stack}
                        {e.digest && `\ndigest ${e.digest}`}
                      </pre>
                    </details>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge tone={e.count > 9 ? "red" : "yellow"}>{e.count === 1 ? "Once" : `${e.count} times`}</Badge>
                  {!solved && (
                    <form action={solveError.bind(null, e.id)}>
                      <SubmitButton variant="secondary" pendingText="Saving...">
                        Solved
                      </SubmitButton>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </PageFrame>
  );
}
