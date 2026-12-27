import Link from "next/link";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { branchWhere } from "@/lib/branches";
import { computeInvoiceTotal } from "@/lib/invoicing-math";
import { deleteRepeat, pauseRepeat, runRepeatNow } from "@/lib/actions/repeat";
import { EVERY_LABEL, perMonth } from "@/lib/repeat";
import { CURRENCY_PREFIX, formatCurrency, formatDate } from "@/lib/utils";
import { KpiCard } from "@/components/dash-viz/kpi-card";
import { VIZ } from "@/components/dash-viz/colors";
import { Notice, PageFrame, Panel, strong } from "@/components/finance/frame";
import { SectionTabs } from "@/components/layout/section-tabs";
import { Badge } from "@/components/ui-dark/badge";
import { buttonStyles } from "@/components/ui-dark/button";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { CalendarClock, Plus, Receipt, Wallet } from "@/components/ui/icons";

export const metadata = { title: "Repeat invoices" };

export default async function RepeatPage({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const { companyId } = await verifySession();
  const { saved } = await searchParams;
  const list = await db.repeatInvoice.findMany({ where: { companyId, ...(await branchWhere()) }, include: { customer: { select: { id: true, name: true } }, lines: true, _count: { select: { invoices: true } } }, orderBy: [{ active: "desc" }, { nextDate: "asc" }] });
  const active = list.filter((r) => r.active);
  const month = active.reduce((s, r) => s + perMonth(computeInvoiceTotal(r.lines, r.taxRate), r.every), 0);

  return (
    <PageFrame title="Invoicing" tabs={<SectionTabs section="Invoicing" />}>
      <div className="mt-5 flex justify-end">
        <Link href="/dashboard/invoicing/repeat/new" className={buttonStyles("primary")}>
          <Plus className="h-4 w-4" />
          New repeat invoice
        </Link>
      </div>
      {saved && <Notice tone="good">Saved. AIBOS makes the invoice on its date.</Notice>}
      {list.length > 0 && (
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <KpiCard label="Fixed income a month" value={month} prefix={CURRENCY_PREFIX} icon={Wallet} color={VIZ.emerald} hint={`From ${active.length} repeat ${active.length === 1 ? "invoice" : "invoices"}`} />
          <KpiCard label="Next one" value={active[0] ? computeInvoiceTotal(active[0].lines, active[0].taxRate) : 0} prefix={CURRENCY_PREFIX} icon={CalendarClock} color={VIZ.blue} hint={active[0] ? `${active[0].customer.name}, ${formatDate(active[0].nextDate)}` : "Nothing planned"} />
        </div>
      )}
      <Panel>
        {list.length === 0 ? (
          <EmptyState icon={Receipt} title="No repeat invoices yet" description="For customers who pay the same every month, such as a contract or rent. Set it up once and AIBOS makes each invoice on time." action={{ href: "/dashboard/invoicing/repeat/new", label: "New repeat invoice" }} />
        ) : (
          <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
            {list.map((r) => (
              <li key={r.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/dashboard/invoicing/repeat/${r.id}`} className={`${strong} hover:text-blue-400`}>
                      {r.customer.name}
                    </Link>
                    <Badge tone={r.active ? "green" : "slate"}>{r.active ? EVERY_LABEL[r.every] : r.endDate && r.nextDate > r.endDate ? "Finished" : "Paused"}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-slate-400 light:text-slate-500">
                    <span className="tabular-nums text-slate-200 light:text-slate-800">{formatCurrency(computeInvoiceTotal(r.lines, r.taxRate))}</span>, {r.lines.map((l) => l.description).join(", ").slice(0, 120)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {r.active && `Next on ${formatDate(r.nextDate)}, ${r.autoSend ? "emailed by itself" : "as a draft"}. `}
                    {r._count.invoices} made so far
                    {r.note && `. ${r.note}`}
                  </p>
                  {r.lastError && <p className="mt-1 text-sm text-amber-400 light:text-amber-800">{r.lastError}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {r.active && (
                    <form action={runRepeatNow.bind(null, r.id)}>
                      <SubmitButton variant="ghost" pendingText="Making...">
                        Make it now
                      </SubmitButton>
                    </form>
                  )}
                  <form action={pauseRepeat.bind(null, r.id, !r.active)}>
                    <SubmitButton variant="ghost" pendingText="Saving...">
                      {r.active ? "Pause" : "Start again"}
                    </SubmitButton>
                  </form>
                  <DeleteButton action={deleteRepeat.bind(null, r.id)} confirmMessage="Stop and delete this repeat invoice? Invoices already made stay." />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </PageFrame>
  );
}
