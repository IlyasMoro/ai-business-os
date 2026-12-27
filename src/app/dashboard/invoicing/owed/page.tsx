import Link from "next/link";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { branchWhere } from "@/lib/branches";
import { parsePage } from "@/lib/pagination";
import { Pagination } from "@/components/ui/pagination";
import { ageByPerson } from "@/lib/ageing";
import { balanceDue } from "@/lib/invoice-rules";
import { emailStatement } from "@/lib/actions/statements";
import { CURRENCY_PREFIX, formatCurrency } from "@/lib/utils";
import { KpiCard } from "@/components/dash-viz/kpi-card";
import { VIZ } from "@/components/dash-viz/colors";
import { AgeingTable } from "@/components/finance/ageing-table";
import { Notice, PageFrame, Panel } from "@/components/finance/frame";
import { SectionTabs } from "@/components/layout/section-tabs";
import { buttonStyles } from "@/components/ui-dark/button";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { AlertTriangle, CheckCircle2, Download, Users, Wallet } from "@/components/ui/icons";

const PER_PAGE = 100;

export const metadata = { title: "Who owes you" };

export default async function OwedPage({ searchParams }: { searchParams: Promise<{ why?: string; sent?: string; page?: string }> }) {
  const { companyId } = await verifySession();
  const { why, sent, page: rawPage } = await searchParams;
  const page = parsePage(rawPage);
  const invoices = await db.invoice.findMany({
    where: { companyId, ...(await branchWhere()), status: { in: ["SENT", "OVERDUE"] } },
    select: { customerId: true, customer: { select: { name: true } }, dueDate: true, totalAmount: true, amountPaid: true, amountCredited: true },
  });
  const { rows, total } = ageByPerson(invoices.map((i) => ({ personId: i.customerId, name: i.customer.name, dueDate: i.dueDate, owed: balanceDue(i) })), new Date());
  const late = total.total - total.current;
  const old = total.d90 + total.older;

  return (
    <PageFrame title="Invoicing" tabs={<SectionTabs section="Invoicing" />}>
      {why && <Notice tone="bad">{why}</Notice>}
      {sent && <Notice tone="good">Statement sent to {sent}.</Notice>}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Customers owe you" value={total.total} prefix={CURRENCY_PREFIX} icon={Wallet} color={VIZ.blue} hint={`${rows.length} ${rows.length === 1 ? "customer" : "customers"}`} />
        <KpiCard label="Late" value={late} prefix={CURRENCY_PREFIX} icon={AlertTriangle} color={late > 0 ? VIZ.amber : VIZ.emerald} progress={total.total > 0 ? { pct: (late / total.total) * 100, label: `${Math.round((late / total.total) * 100)}% of what is owed` } : undefined} hint={total.total > 0 ? undefined : "Nothing is late"} />
        <KpiCard label="Over 60 days late" value={old} prefix={CURRENCY_PREFIX} icon={Users} color={old > 0 ? VIZ.red : VIZ.emerald} hint={old > 0 ? "Call these customers first" : "Nothing this old"} />
      </div>
      <Panel>
        {rows.length === 0 ? (
          <EmptyState icon={CheckCircle2} title="Nobody owes you money" description="Sent invoices that are not paid yet appear here, by how late they are." action={{ href: "/dashboard/invoicing/new", label: "New invoice" }} />
        ) : (
          <AgeingTable
            who="Customer"
            rows={rows.slice((page - 1) * PER_PAGE, page * PER_PAGE)}
            total={total}
            href={(id) => `/dashboard/crm/${id}`}
            action={(r) => (
              <span className="flex justify-end gap-1">
                <a href={`/api/customers/${r.id}/statement`} target="_blank" rel="noreferrer" aria-label={`Statement for ${r.name}`} className={buttonStyles("ghost", "sm")}>
                  <Download className="h-4 w-4" />
                  Statement
                </a>
                <form action={emailStatement.bind(null, r.id)}>
                  <SubmitButton variant="ghost" pendingText="Sending...">
                    Email it
                  </SubmitButton>
                </form>
              </span>
            )}
          />
        )}
        <Pagination page={page} totalPages={Math.ceil(rows.length / PER_PAGE)} basePath="/dashboard/invoicing/owed" query={{}} />
      </Panel>
      {late > 0 && (
        <p className="mt-3 text-sm text-slate-500">
          {formatCurrency(late)} is past its due date. AIBOS can send reminders by itself: switch on overdue reminders under{" "}
          <Link href="/dashboard/automation" className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
            Automation
          </Link>
          .
        </p>
      )}
    </PageFrame>
  );
}
