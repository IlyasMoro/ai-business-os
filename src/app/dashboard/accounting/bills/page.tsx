import Link from "next/link";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { branchWhere } from "@/lib/branches";
import type { Prisma } from "@/generated/prisma/client";
import { ageByPerson } from "@/lib/ageing";
import { BILL_STATUS_LABEL, billBalance, billStatus } from "@/lib/bill-rules";
import { CURRENCY_PREFIX, formatCurrency, formatDate } from "@/lib/utils";
import { parsePage, PAGE_SIZE } from "@/lib/pagination";
import { KpiCard } from "@/components/dash-viz/kpi-card";
import { VIZ } from "@/components/dash-viz/colors";
import { AgeingTable } from "@/components/finance/ageing-table";
import { bodyRow, headRow, PageFrame, Panel, strong, td, tdNum, th, thNum } from "@/components/finance/frame";
import { SectionTabs } from "@/components/layout/section-tabs";
import { BILL_TONE } from "@/components/finance/bill-tone";
import { Badge } from "@/components/ui-dark/badge";
import { buttonStyles } from "@/components/ui-dark/button";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { fieldStyles } from "@/components/ui-dark/input";
import { Pagination } from "@/components/ui/pagination";
import { AlertTriangle, CalendarClock, Download, Plus, Receipt, Search, Wallet } from "@/components/ui/icons";

export const metadata = { title: "Supplier bills" };

export default async function BillsPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; show?: string }> }) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const { q, page: rawPage, show } = await searchParams;
  const page = parsePage(rawPage);
  const inBranch = await branchWhere();
  const now = new Date();
  const base: Prisma.SupplierBillWhereInput = { companyId, ...inBranch };
  const unpaid = await db.supplierBill.findMany({
    where: { ...base, amountPaid: { lt: db.supplierBill.fields.totalAmount } },
    select: { id: true, totalAmount: true, amountPaid: true, dueDate: true, supplierId: true, supplier: { select: { name: true } } },
  });
  const open = unpaid.filter((b) => billBalance(b) > 0);
  const { rows, total } = ageByPerson(open.map((b) => ({ personId: b.supplierId, name: b.supplier.name, dueDate: b.dueDate, owed: billBalance(b) })), now);
  const week = open.filter((b) => billStatus(b, now) !== "OVERDUE" && b.dueDate.getTime() - now.getTime() < 7 * 86_400_000);
  const late = total.total - total.current;

  const all = show === "all" || Boolean(q);
  const where: Prisma.SupplierBillWhereInput = {
    ...base,
    ...(all ? {} : { id: { in: open.map((b) => b.id) } }),
    ...(q && { OR: [{ billNumber: { contains: q, mode: "insensitive" } }, { reference: { contains: q, mode: "insensitive" } }, { supplier: { name: { contains: q, mode: "insensitive" } } }] }),
  };
  const [bills, count] = await Promise.all([
    db.supplierBill.findMany({ where, include: { supplier: { select: { name: true } } }, orderBy: all ? { issueDate: "desc" } : { dueDate: "asc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    db.supplierBill.count({ where }),
  ]);

  return (
    <PageFrame title="Accounting" tabs={<SectionTabs section="Accounting" />}>
      <div className="mt-5 flex flex-wrap items-center gap-3 sm:justify-end">
        <form method="GET" className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input type="search" name="q" autoComplete="off" aria-label="Search bills" placeholder="Number or supplier..." defaultValue={q} className={fieldStyles("pl-9")} />
        </form>
        <a href="/api/export/supplier-bills" className={buttonStyles("secondary")}>
          <Download className="h-4 w-4" />
          Export CSV
        </a>
        <Link href="/dashboard/accounting/bills/new" className={buttonStyles("primary")}>
          <Plus className="h-4 w-4" />
          New bill
        </Link>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="You owe suppliers" value={total.total} prefix={CURRENCY_PREFIX} icon={Wallet} color={VIZ.amber} hint={`${open.length} ${open.length === 1 ? "bill" : "bills"} to pay`} />
        <KpiCard label="Overdue" value={late} prefix={CURRENCY_PREFIX} icon={AlertTriangle} color={VIZ.red} hint={late > 0 ? "Past the due date" : "Nothing overdue"} />
        <KpiCard label="Due in 7 days" value={week.reduce((s, b) => s + billBalance(b), 0)} prefix={CURRENCY_PREFIX} icon={CalendarClock} color={VIZ.blue} hint={`${week.length} ${week.length === 1 ? "bill" : "bills"}`} />
      </div>

      {rows.length > 0 && !q && (
        <Panel>
          <h2 className={`px-5 pt-5 text-sm ${strong}`}>What you owe, by supplier</h2>
          <AgeingTable who="Supplier" rows={rows} total={total} href={(id) => `/dashboard/procurement/suppliers/${id}`} />
        </Panel>
      )}

      <Panel>
        <div className="flex items-center justify-between gap-3 px-5 pt-5">
          <h2 className={`text-sm ${strong}`}>{q ? "Bills found" : all ? "All bills" : "Bills to pay, the first due on top"}</h2>
          {!q && (
            <Link href={all ? "/dashboard/accounting/bills" : "/dashboard/accounting/bills?show=all"} scroll={false} className="text-sm font-medium text-cyan-300 hover:text-cyan-200 light:text-cyan-700">
              {all ? "Only to pay" : "Show all"}
            </Link>
          )}
        </div>
        {bills.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={q ? "No bills match your search" : "Nothing to pay"}
            description={q ? "Try the supplier's name or their invoice number." : "Receive a purchase order and its bill appears here, or add one for rent and other costs."}
            action={q ? { href: "/dashboard/accounting/bills", label: "Clear search", variant: "secondary" } : { href: "/dashboard/accounting/bills/new", label: "New bill" }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className={headRow}>
                  <th className={th}>Bill</th>
                  <th className={th}>Supplier</th>
                  <th className={th}>For</th>
                  <th className={th}>Status</th>
                  <th className={th}>Pay before</th>
                  <th className={thNum}>Total</th>
                  <th className={thNum}>Still to pay</th>
                </tr>
              </thead>
              <tbody>
                {bills.map((b) => {
                  const status = billStatus(b, now);
                  return (
                    <tr key={b.id} className={bodyRow}>
                      <td className="px-5 py-3">
                        <Link href={`/dashboard/accounting/bills/${b.id}`} className={`tabular-nums ${strong} hover:text-blue-400`}>
                          {b.billNumber}
                        </Link>
                        {b.reference && <span className="block text-xs text-slate-500">{b.reference}</span>}
                      </td>
                      <td className={td}>{b.supplier.name}</td>
                      <td className={td}>{b.category}</td>
                      <td className="px-5 py-3">
                        <Badge tone={BILL_TONE[status]}>{BILL_STATUS_LABEL[status]}</Badge>
                      </td>
                      <td className={`${td} whitespace-nowrap`}>{formatDate(b.dueDate)}</td>
                      <td className={tdNum}>{formatCurrency(b.totalAmount)}</td>
                      <td className={tdNum}>{formatCurrency(billBalance(b))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} totalPages={Math.ceil(count / PAGE_SIZE)} basePath="/dashboard/accounting/bills" query={{ ...(q && { q }), ...(show && { show }) }} />
      </Panel>
    </PageFrame>
  );
}
