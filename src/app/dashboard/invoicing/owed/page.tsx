import Link from "next/link";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { branchWhere } from "@/lib/branches";
import { parsePage } from "@/lib/pagination";
import { Pagination } from "@/components/ui/pagination";
import { ageByPerson } from "@/lib/ageing";
import { balanceDue } from "@/lib/invoice-rules";
import { emailStatement } from "@/lib/actions/statements";
import { chaseByEmail } from "@/lib/actions/chase";
import { CHASE_LABEL, CHASE_REST_DAYS } from "@/lib/chase";
import { canEmailForCompany } from "@/lib/email-for-company";
import { customersToChase } from "@/lib/chase-data";
import { getWhatsAppContext } from "@/lib/whatsapp-context";
import { ChaseRow } from "@/components/finance/chase-row";
import { ActionButton } from "@/components/quotes/confirm-action";
import { CURRENCY_PREFIX, formatCurrency, formatDate } from "@/lib/utils";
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
/** Customers to ask, before "Show all". */
const CHASE_SHOWN = 6;

export const metadata = { title: "Who owes you" };

export default async function OwedPage({ searchParams }: { searchParams: Promise<{ why?: string; sent?: string; reminded?: string; all?: string; page?: string }> }) {
  const { companyId } = await verifySession();
  const { why, sent, reminded, all, page: rawPage } = await searchParams;
  const page = parsePage(rawPage);
  const invoices = await db.invoice.findMany({
    where: { companyId, ...(await branchWhere()), status: { in: ["SENT", "OVERDUE"] } },
    select: { customerId: true, customer: { select: { name: true } }, dueDate: true, totalAmount: true, amountPaid: true, amountCredited: true },
  });
  const { rows, total } = ageByPerson(invoices.map((i) => ({ personId: i.customerId, name: i.customer.name, dueDate: i.dueDate, owed: balanceDue(i) })), new Date());
  const wa = await getWhatsAppContext();
  const chase = await customersToChase(companyId, { name: wa.senderName, company: wa.myCompany });
  const toAsk = chase.filter((c) => c.rested);
  // Without an email service the buttons would only fail: WhatsApp still works.
  const mail = await canEmailForCompany(companyId);
  const canEmail = mail ? toAsk.filter((c) => c.email).length : 0;
  const late = total.total - total.current;
  const old = total.d90 + total.older;

  return (
    <PageFrame title="Invoicing" tabs={<SectionTabs section="Invoicing" />}>
      {why && <Notice tone="bad">{why}</Notice>}
      {sent && <Notice tone="good">Statement sent to {sent}.</Notice>}
      {reminded && <Notice tone="good">Reminder sent to {reminded}.</Notice>}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Customers owe you" value={total.total} prefix={CURRENCY_PREFIX} icon={Wallet} color={VIZ.blue} hint={`${rows.length} ${rows.length === 1 ? "customer" : "customers"}`} />
        <KpiCard label="Late" value={late} prefix={CURRENCY_PREFIX} icon={AlertTriangle} color={late > 0 ? VIZ.amber : VIZ.emerald} progress={total.total > 0 ? { pct: (late / total.total) * 100, label: `${Math.round((late / total.total) * 100)}% of what is owed` } : undefined} hint={total.total > 0 ? undefined : "Nothing is late"} />
        <KpiCard label="Over 60 days late" value={old} prefix={CURRENCY_PREFIX} icon={Users} color={old > 0 ? VIZ.red : VIZ.emerald} hint={old > 0 ? "Call these customers first" : "Nothing this old"} />
      </div>
      {chase.length > 0 && (
        <Panel>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] px-5 py-4 light:border-slate-200">
            <div>
              <h2 className="text-lg font-semibold text-slate-50 light:text-slate-900">{toAsk.length > 0 ? "Ask for your money today" : "Everyone has been asked"}</h2>
              <p className="mt-0.5 text-sm text-slate-400 light:text-slate-600">
                {toAsk.length > 0 ? `${toAsk.length} ${toAsk.length === 1 ? "customer is" : "customers are"} late. The messages are ready.` : `They come back here ${CHASE_REST_DAYS} days after you asked, if they still have not paid.`}
              </p>
            </div>
            {canEmail > 1 && (
              <ActionButton action={chaseByEmail.bind(null, null)} variant="primary" confirmMessage={`Email a payment reminder to ${canEmail} customers now?`}>
                Email all {canEmail}
              </ActionButton>
            )}
          </div>
          <ul>
            {(all ? chase : chase.slice(0, CHASE_SHOWN)).map((c) => (
              <ChaseRow
                key={c.id}
                id={c.id}
                name={c.name}
                owed={formatCurrency(c.owed)}
                facts={`${c.count} ${c.count === 1 ? "invoice" : "invoices"}, ${c.count === 1 ? "" : "oldest "}${c.days} ${c.days === 1 ? "day" : "days"} late`}
                tone={c.tone}
                toneLabel={CHASE_LABEL[c.tone]}
                asked={c.asked ? formatDate(c.asked) : null}
                rested={c.rested}
                message={c.message}
                number={wa.number(c.phone)}
                email={mail ? c.email : null}
              />
            ))}
          </ul>
          {!all && chase.length > CHASE_SHOWN && (
            <p className="border-t border-white/[0.06] px-5 py-3 light:border-slate-200">
              <Link href="/dashboard/invoicing/owed?all=1" className="text-sm font-medium text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
                Show all {chase.length}
              </Link>
            </p>
          )}
        </Panel>
      )}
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
