import { requireRole } from "@/lib/dal";
import { KpiCard } from "@/components/dash-viz/kpi-card";
import { getSalesReport, getStockValueReport, SALES_REPORT_DAYS } from "@/lib/report-data";
import { db } from "@/lib/db";
import { getBranchContext } from "@/lib/branches";
import { getProfitByBranch } from "@/lib/branch-profit-data";
import { formatCompactCurrency, CURRENCY_PREFIX, formatCurrency } from "@/lib/utils";
import { format } from "date-fns";
import { reportRange } from "@/lib/report-range";
import { RangePicker } from "@/components/reports/range-picker";
import { DonutChart } from "@/components/dash-viz/donut-chart";
import { GroupedBarChart } from "@/components/dash-viz/grouped-bar-chart";
import { auditHref, formatAuditAction, formatAuditDetails } from "@/lib/audit-format";
import { rankCustomers } from "@/lib/customer-ranking";
import Link from "next/link";
import { VIZ } from "@/components/dash-viz/colors";
import { formatQty } from "@/lib/quantity";
import { forecastNextMonthRevenue } from "@/lib/ai-tools";
import { CopilotMark } from "@/components/brand/copilot-mark";
import { BarChart3, Download, Wallet, TrendingDown } from "@/components/ui/icons";
import { buttonStyles } from "@/components/ui-dark/button";
import { StatusBadge } from "@/components/ui-dark/badge";
import { getCampaignsWithStats } from "@/lib/campaign-data";
import { formatRoi, totalStats } from "@/lib/campaign-stats";

export const metadata = { title: "Reports" };

const orderStatusOrder = ["PENDING", "CONFIRMED", "FULFILLED", "CANCELLED"] as const;
const orderStatusColor: Record<(typeof orderStatusOrder)[number], string> = {
  PENDING: VIZ.muted,
  CONFIRMED: VIZ.blue,
  FULFILLED: VIZ.emerald,
  CANCELLED: VIZ.red,
};

// Badge tones for the recent invoices and AI activity lists.
const INVOICE_TONE = { DRAFT: "slate", SENT: "blue", PAID: "green", OVERDUE: "red" } as const;
const AI_ACTION_TONE = { PENDING: "yellow", APPROVED: "blue", EXECUTED: "green", REJECTED: "slate", FAILED: "red" } as const;

const invoiceStatusOrder = ["DRAFT", "SENT", "PAID", "OVERDUE"] as const;
const invoiceStatusColor: Record<(typeof invoiceStatusOrder)[number], string> = {
  DRAFT: VIZ.muted,
  SENT: VIZ.blue,
  PAID: VIZ.emerald,
  OVERDUE: VIZ.red,
};

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string }> }) {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const companyId = session.companyId;

  const range = reportRange(await searchParams);
  const date = { gte: range.from, lte: range.to };
  // Everything follows the top bar switcher, except the profit by branch
  // table, which compares all branches side by side.
  const { viewBranch, branches } = await getBranchContext();
  const inBranch = viewBranch ? { branchId: viewBranch.id } : {};
  const multiBranch = branches.filter((b) => b.active).length > 1;

  const [
    orderGroups,
    invoiceGroups,
    transactions,
    customersWithOrders,
    recentInvoices,
    recentAiActions,
    recentAuditLogs,
  ] = await Promise.all([
    db.order.groupBy({ by: ["status"], where: { companyId, createdAt: date, ...inBranch }, _count: { _all: true } }),
    db.invoice.groupBy({ by: ["status"], where: { companyId, issueDate: date, ...inBranch }, _count: { _all: true } }),
    db.transaction.findMany({
      where: { companyId, date, ...inBranch },
      select: { type: true, amount: true, date: true },
    }),
    db.customer.findMany({
      where: { companyId },
      select: { name: true, orders: { where: { ...inBranch, createdAt: date }, select: { totalAmount: true } } },
    }),
    db.invoice.findMany({
      where: { companyId, ...inBranch },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, invoiceNumber: true, totalAmount: true, status: true, customer: { select: { name: true } } },
    }),
    db.aiAction.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, summary: true, status: true, createdAt: true, requestedBy: { select: { name: true } } },
    }),
    db.auditLog.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, action: true, entityType: true, entityId: true, metadata: true, createdAt: true, userName: true, user: { select: { name: true } } },
    }),
  ]);

  const [forecast, profit, allCampaigns, stock, sales] = await Promise.all([
    forecastNextMonthRevenue(companyId, viewBranch?.id ?? null),
    multiBranch ? getProfitByBranch(companyId, range) : Promise.resolve(null),
    getCampaignsWithStats(companyId),
    getStockValueReport(companyId, viewBranch?.id ?? null),
    getSalesReport(companyId, viewBranch?.id ?? null),
  ]);
  // Campaigns that have spent money or brought leads, best revenue first.
  const reportCampaigns = allCampaigns
    .filter((c) => c.stats.spent > 0 || c.stats.leads > 0)
    .sort((a, b) => b.stats.revenue - a.stats.revenue || b.stats.leads - a.stats.leads);
  const campaignTotals = totalStats(reportCampaigns.map((c) => c.stats));
  const CAMPAIGN_ROWS = 8;

  const orderCountByStatus = new Map(orderGroups.map((g) => [g.status, g._count._all]));
  const invoiceCountByStatus = new Map(invoiceGroups.map((g) => [g.status, g._count._all]));
  const totalOrders = orderGroups.reduce((s, g) => s + g._count._all, 0);
  const totalInvoices = invoiceGroups.reduce((s, g) => s + g._count._all, 0);

  const monthly = range.months.map((month) => {
    const monthTx = transactions.filter((t) => t.date >= month.start && t.date <= month.end);
    const income = monthTx.filter((t) => t.type === "INCOME").reduce((s, t) => s + t.amount, 0);
    const expense = monthTx.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + t.amount, 0);
    return { label: month.label, longLabel: month.longLabel, income, expense };
  });

  const totalIncome = monthly.reduce((s, m) => s + m.income, 0);
  const totalExpense = monthly.reduce((s, m) => s + m.expense, 0);
  const net = totalIncome - totalExpense;

  const rankedCustomers = rankCustomers(
    customersWithOrders.map((c) => ({ name: c.name, total: c.orders.reduce((s, o) => s + o.totalAmount, 0) }))
  );
  // IDs in the activity log (branches) shown by name.
  const branchNames = new Map(branches.map((b) => [b.id, b.name]));

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Reports</h1>
          <p className="mt-1 text-sm text-slate-400 light:text-slate-500">
            Income, sales and invoices, {range.label}
            {viewBranch ? `, at ${viewBranch.name}` : ""}.
          </p>
        </div>
        <a
          href={`/api/reports/pdf?${range.query}`}
          className={buttonStyles("primary", "md", "shrink-0")}
        >
          <Download className="h-4 w-4" />
          Download PDF
        </a>
      </div>

      <RangePicker range={range} />

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Income" value={totalIncome} prefix={CURRENCY_PREFIX} icon={Wallet} color={VIZ.emerald} trend={monthly.map((m) => m.income)} trendLabels={monthly.map((m) => m.longLabel)} />
        <KpiCard label="Expenses" value={totalExpense} prefix={CURRENCY_PREFIX} icon={TrendingDown} color={VIZ.red} trend={monthly.map((m) => m.expense)} trendLabels={monthly.map((m) => m.longLabel)} />
        <KpiCard
          label="Net"
          value={net}
          prefix={CURRENCY_PREFIX}
          icon={BarChart3}
          color={net >= 0 ? VIZ.blue : VIZ.red}
          trend={monthly.map((m) => m.income - m.expense)}
          trendLabels={monthly.map((m) => m.longLabel)}
        />
        <KpiCard label="Expected income next month" value={forecast.estimatedNextMonthRevenue} prefix={CURRENCY_PREFIX} icon={CopilotMark} color={VIZ.cyan} hint="Average of the last three full months" />
      </div>

      {profit && (
        <div className="mt-6 rounded-2xl border border-white/[0.09] p-6 glass light:border-white/80">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-50 light:text-slate-900">Profit by branch</h2>
              <p className="text-xs text-slate-500">
                All branches side by side. Money not tied to a branch shows as company wide.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link href="/dashboard/reports/branches" className={buttonStyles("primary", "sm")}>
                Compare branches
              </Link>
              <a href={`/api/export/branch-profit?${range.query}`} className={buttonStyles("secondary", "sm")}>
                <Download className="h-4 w-4" />
                CSV
              </a>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] text-left text-slate-500 light:border-slate-200">
                  <th className="py-2 pr-4 font-medium">Branch</th>
                  <th className="py-2 pr-4 text-right font-medium">Income</th>
                  <th className="py-2 pr-4 text-right font-medium">Expenses</th>
                  <th className="py-2 pr-4 text-right font-medium">Net</th>
                  <th className="py-2 text-right font-medium">Margin</th>
                </tr>
              </thead>
              <tbody>
                {[...profit.rows, profit.total].map((r, i, all) => {
                  const isTotal = i === all.length - 1;
                  return (
                    <tr
                      key={r.branchId ?? r.name}
                      className={isTotal ? "border-t border-white/[0.12] font-semibold light:border-slate-300" : "border-b border-white/[0.04]"}
                    >
                      <td className={`py-2 pr-4 ${r.branchId === null && !isTotal ? "text-slate-400" : "text-slate-50 light:text-slate-900"}`}>{r.name}</td>
                      <td className="py-2 pr-4 text-right tabular-nums text-slate-300 light:text-slate-700">{formatCurrency(r.income, { cents: false })}</td>
                      <td className="py-2 pr-4 text-right tabular-nums text-slate-300 light:text-slate-700">{formatCurrency(r.expense, { cents: false })}</td>
                      <td className={`py-2 pr-4 text-right tabular-nums ${r.net < 0 ? "text-red-400" : "text-slate-50 light:text-slate-900"}`}>
                        {formatCurrency(r.net, { cents: false })}
                      </td>
                      <td className="py-2 text-right tabular-nums text-slate-300 light:text-slate-600">
                        {r.marginPct === null ? "n/a" : `${r.marginPct.toFixed(1)}%`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-6 glass">
        <h2 className="mb-4 text-sm font-semibold text-slate-50 light:text-slate-900">Portfolio breakdown</h2>
        <div className="flex flex-col items-center justify-around gap-8 sm:flex-row sm:items-start">
          <DonutChart
            title="Income vs expenses"
            centerValue={formatCompactCurrency(net)}
            centerLabel="net"
            slices={[
              { label: "Income", value: Math.max(0, totalIncome), color: VIZ.emerald },
              { label: "Expenses", value: Math.max(0, totalExpense), color: VIZ.red },
            ]}
          />
          <DonutChart
            title="Orders by status"
            centerValue={String(totalOrders)}
            centerLabel="orders"
            slices={orderStatusOrder.map((status) => ({
              label: status.charAt(0) + status.slice(1).toLowerCase(),
              value: orderCountByStatus.get(status) ?? 0,
              color: orderStatusColor[status],
            }))}
          />
          <DonutChart
            title="Invoices by status"
            centerValue={String(totalInvoices)}
            centerLabel="invoices"
            slices={invoiceStatusOrder.map((status) => ({
              label: status.charAt(0) + status.slice(1).toLowerCase(),
              value: invoiceCountByStatus.get(status) ?? 0,
              color: invoiceStatusColor[status],
            }))}
          />
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-6 glass">
        <h2 className="mb-4 text-sm font-semibold text-slate-50 light:text-slate-900">Revenue vs expenses</h2>
        <GroupedBarChart
          data={monthly.map((m) => ({ label: m.label, longLabel: m.longLabel, a: m.income, b: m.expense }))}
          aLabel="Income"
          bLabel="Expenses"
        />
      </div>

      <div className="mt-6 rounded-2xl border border-white/[0.09] p-6 glass light:border-white/80">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-50 light:text-slate-900">Customers by order value</h2>
          {rankedCustomers.length > 0 && (
            <p className="text-xs text-slate-500">
              {rankedCustomers.length === 1
                ? "Comparison with the average starts from two customers."
                : "Share of order value, and how each compares with the average customer."}
            </p>
          )}
        </div>
        {rankedCustomers.length === 0 ? (
          <p className="text-sm text-slate-500">No order value recorded yet.</p>
        ) : (
          <ol className="space-y-3">
            {rankedCustomers.map((c) => (
              <li key={c.name} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5">
                <span className="text-xs tabular-nums text-slate-500">{c.rank}</span>
                <span className="truncate text-sm text-slate-100 light:text-slate-800">{c.name}</span>
                <span className="flex items-baseline gap-3 tabular-nums">
                  <span className="text-sm text-slate-50 light:text-slate-900">{formatCompactCurrency(c.total)}</span>
                  <span className="w-10 text-right text-xs text-slate-500">{Math.round(c.sharePct)}%</span>
                  {c.vsAveragePct !== null && (
                    <span
                      className={`w-16 text-right text-xs ${
                        c.vsAveragePct > 0
                          ? "text-emerald-400 light:text-emerald-700"
                          : c.vsAveragePct < 0
                            ? "text-red-400 light:text-red-700"
                            : "text-slate-500"
                      }`}
                    >
                      {c.vsAveragePct > 0 ? "▲ +" : c.vsAveragePct < 0 ? "▼ " : ""}
                      {c.vsAveragePct}%
                    </span>
                  )}
                </span>
                <span className="col-start-2 col-end-4 block h-1.5 overflow-hidden rounded-full bg-white/[0.06] light:bg-slate-900/[0.07]">
                  <span className="block h-full rounded-full" style={{ width: `${c.barPct}%`, backgroundColor: VIZ.blue }} />
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
        <div className="rounded-2xl border border-white/[0.09] p-6 glass light:border-white/80">
          <h2 className="text-sm font-semibold text-slate-50 light:text-slate-900">Sales, last {SALES_REPORT_DAYS} days</h2>
          <p className="text-xs text-slate-500">Orders fulfilled in that time{viewBranch ? ` at ${viewBranch.name}` : ""}.</p>
          <div className="mt-4 grid grid-cols-3 gap-3 text-sm">
            <div>
              <p className="text-slate-500">Orders</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-slate-50 light:text-slate-900">{sales.orderCount}</p>
            </div>
            <div>
              <p className="text-slate-500">Revenue</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-slate-50 light:text-slate-900">{formatCompactCurrency(sales.revenue)}</p>
            </div>
            <div>
              <p className="text-slate-500">Average order</p>
              <p className="mt-1 text-lg font-semibold tabular-nums text-slate-50 light:text-slate-900">
                {sales.averageOrder === null ? "n/a" : formatCompactCurrency(sales.averageOrder)}
              </p>
            </div>
          </div>
          {sales.products.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No orders fulfilled in this time.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="mt-4 w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06] text-left text-slate-500 light:border-slate-200">
                    <th className="py-2 pr-3 font-medium">Best sellers</th>
                    <th className="py-2 pr-3 text-right font-medium">Units</th>
                    <th className="py-2 pr-3 text-right font-medium">Sales</th>
                    <th className="py-2 text-right font-medium">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {sales.products.map((p) => (
                    <tr key={p.id} className="border-b border-white/[0.04] last:border-0">
                      <td className="max-w-[12rem] truncate py-2 pr-3">
                        <Link href={`/dashboard/inventory/${p.id}`} className="text-slate-50 hover:text-blue-400 light:text-slate-900">
                          {p.name}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums text-slate-300 light:text-slate-600">{formatQty(p.units)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums text-slate-300 light:text-slate-600">{formatCurrency(p.value, { cents: false })}</td>
                      <td className="py-2 text-right tabular-nums text-slate-500">{p.sharePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-white/[0.09] p-6 glass light:border-white/80">
          <h2 className="text-sm font-semibold text-slate-50 light:text-slate-900">Stock value at cost</h2>
          <p className="text-xs text-slate-500">
            What the stock on hand cost{viewBranch ? ` at ${viewBranch.name}` : ""}.
            {stock.missingCost > 0 && ` ${stock.missingCost} product${stock.missingCost === 1 ? " has" : "s have"} stock but no cost, counted as R 0.`}
          </p>
          <p className="mt-4 text-2xl font-semibold tabular-nums text-slate-50 light:text-slate-900">{formatCompactCurrency(stock.total)}</p>
          {stock.branches.length > 1 && (
            <ul className="mt-3 space-y-1 text-sm">
              {stock.branches.map((b) => (
                <li key={b.id} className="flex justify-between gap-3">
                  <span className="text-slate-300 light:text-slate-600">{b.name}</span>
                  <span className="tabular-nums text-slate-50 light:text-slate-900">{formatCompactCurrency(b.value)}</span>
                </li>
              ))}
            </ul>
          )}
          {stock.products.length > 0 && (
            <div className="overflow-x-auto">
              <table className="mt-4 w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06] text-left text-slate-500 light:border-slate-200">
                    <th className="py-2 pr-3 font-medium">Most stock value</th>
                    <th className="py-2 pr-3 text-right font-medium">Units</th>
                    <th className="py-2 text-right font-medium">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {stock.products.map((p) => (
                    <tr key={p.id} className="border-b border-white/[0.04] last:border-0">
                      <td className="max-w-[12rem] truncate py-2 pr-3">
                        <Link href={`/dashboard/inventory/${p.id}`} className="text-slate-50 hover:text-blue-400 light:text-slate-900">
                          {p.name}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums text-slate-300 light:text-slate-600">{formatQty(p.units)}</td>
                      <td className="py-2 text-right tabular-nums text-slate-300 light:text-slate-600">{formatCurrency(p.value, { cents: false })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-white/[0.09] p-6 glass light:border-white/80">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-50 light:text-slate-900">Campaigns</h2>
            <p className="text-xs text-slate-500">
              What each campaign spent and what its leads went on to buy. Company wide, as campaigns have no branch.
            </p>
          </div>
          <a href="/api/export/campaigns" className={buttonStyles("secondary", "sm", "shrink-0")}>
            <Download className="h-4 w-4" />
            CSV
          </a>
        </div>
        {reportCampaigns.length === 0 ? (
          <p className="text-sm text-slate-500">
            No campaign has recorded spend or leads yet.{" "}
            <Link href="/dashboard/marketing" className="text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
              Open Marketing
            </Link>
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] text-left text-slate-500 light:border-slate-200">
                  <th className="py-2 pr-4 font-medium">Campaign</th>
                  <th className="py-2 pr-4 text-right font-medium">Spent</th>
                  <th className="py-2 pr-4 text-right font-medium">Leads</th>
                  <th className="py-2 pr-4 text-right font-medium">Cost per lead</th>
                  <th className="py-2 pr-4 text-right font-medium">Customers</th>
                  <th className="py-2 pr-4 text-right font-medium">Revenue</th>
                  <th className="py-2 text-right font-medium">Return</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ...reportCampaigns.slice(0, CAMPAIGN_ROWS).map((c) => ({ key: c.id, name: c.name, href: `/dashboard/marketing/${c.id}`, s: c.stats })),
                  { key: "total", name: reportCampaigns.length > CAMPAIGN_ROWS ? `All ${reportCampaigns.length} campaigns` : "Total", href: null, s: campaignTotals },
                ].map((r) => {
                  const isTotal = r.href === null;
                  return (
                    <tr
                      key={r.key}
                      className={isTotal ? "border-t border-white/[0.12] font-semibold light:border-slate-300" : "border-b border-white/[0.04]"}
                    >
                      <td className="max-w-[16rem] truncate py-2 pr-4 text-slate-50 light:text-slate-900">
                        {r.href ? (
                          <Link href={r.href} className="hover:text-blue-400">
                            {r.name}
                          </Link>
                        ) : (
                          r.name
                        )}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums text-slate-300 light:text-slate-600">{formatCurrency(r.s.spent, { cents: false })}</td>
                      <td className="py-2 pr-4 text-right tabular-nums text-slate-300 light:text-slate-600">{r.s.leads}</td>
                      <td className="py-2 pr-4 text-right tabular-nums text-slate-300 light:text-slate-600">
                        {r.s.costPerLead === null ? "n/a" : formatCurrency(r.s.costPerLead, { cents: false })}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums text-slate-300 light:text-slate-600">{r.s.converted}</td>
                      <td className="py-2 pr-4 text-right tabular-nums text-slate-300 light:text-slate-700">{formatCurrency(r.s.revenue, { cents: false })}</td>
                      <td
                        className={`py-2 text-right tabular-nums ${
                          r.s.roiPct === null ? "text-slate-500" : r.s.roiPct >= 0 ? "text-emerald-400" : "text-red-400"
                        }`}
                      >
                        {formatRoi(r.s.roiPct)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-6 glass">
        <h2 className="mb-4 text-sm font-semibold text-slate-50 light:text-slate-900">Recent invoices</h2>
        {recentInvoices.length === 0 ? (
          <p className="text-sm text-slate-500">No invoices yet.</p>
        ) : (
          <ul className="-mx-2 divide-y divide-white/[0.04] light:divide-slate-200">
            {recentInvoices.map((invoice) => (
              <li key={invoice.id}>
                {/* The whole row opens the invoice, on touch as well as hover. */}
                <Link
                  href={`/dashboard/invoicing/${invoice.id}`}
                  className="flex items-center justify-between gap-4 rounded-lg px-2 py-2.5 transition-colors hover:bg-white/[0.04] light:hover:bg-slate-900/[0.04]"
                >
                  <div className="min-w-0">
                    <p className="tabular-nums text-sm text-slate-200 light:text-slate-800">{invoice.invoiceNumber}</p>
                    <p className="truncate text-xs text-slate-500">{invoice.customer.name}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <StatusBadge status={invoice.status} tone={INVOICE_TONE[invoice.status]} />
                    <span className="w-16 text-right text-sm tabular-nums text-slate-50 light:text-slate-900">
                      {formatCurrency(invoice.totalAmount)}
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-6 glass">
        <h2 className="mb-4 text-sm font-semibold text-slate-50 light:text-slate-900">Recent AI activity</h2>
        {recentAiActions.length === 0 ? (
          <p className="text-sm text-slate-500">No actions have been proposed by the AI assistant yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] light:border-slate-200 text-left text-slate-500">
                  <th className="py-2 font-medium">Action</th>
                  <th className="py-2 font-medium">Requested by</th>
                  <th className="py-2 font-medium">Status</th>
                  <th className="py-2 font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {recentAiActions.map((action) => (
                  <tr key={action.id} className="border-b border-white/[0.04] last:border-0">
                    <td className="py-2 text-slate-50 light:text-slate-900">{action.summary}</td>
                    <td className="py-2 text-slate-400 light:text-slate-500">{action.requestedBy.name}</td>
                    <td className="py-2">
                      <StatusBadge status={action.status} tone={AI_ACTION_TONE[action.status]} />
                    </td>
                    <td className="py-2 text-xs tabular-nums text-slate-500">
                      {format(action.createdAt, "MMM d, HH:mm")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-6 glass">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-50 light:text-slate-900">Recent activity</h2>
          {session.role === "OWNER" && (
            <Link href="/dashboard/security/log" className="text-sm text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
              Full audit log
            </Link>
          )}
        </div>
        {recentAuditLogs.length === 0 ? (
          <p className="text-sm text-slate-500">
            No sensitive changes (payroll, employee, or invoice status) have been recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] light:border-slate-200 text-left text-slate-500">
                  <th className="py-2 font-medium">Action</th>
                  <th className="py-2 font-medium">By</th>
                  <th className="py-2 font-medium">Details</th>
                  <th className="py-2 font-medium">When</th>
                </tr>
              </thead>
              <tbody>
                {recentAuditLogs.map((log) => (
                  <tr key={log.id} className="border-b border-white/[0.04] last:border-0">
                    <td className="py-2 text-slate-50 light:text-slate-900">
                      {auditHref(log.entityType, log.entityId) ? (
                        <Link href={auditHref(log.entityType, log.entityId)!} className="hover:text-blue-400">
                          {formatAuditAction(log.action)}
                        </Link>
                      ) : (
                        formatAuditAction(log.action)
                      )}
                    </td>
                    <td className="py-2 text-slate-400 light:text-slate-500">{log.user?.name ?? log.userName ?? "Someone who left"}</td>
                    <td className="py-2 text-slate-400 light:text-slate-500">{formatAuditDetails(log.metadata, branchNames) ?? "Not set"}</td>
                    <td className="py-2 text-xs tabular-nums text-slate-500">
                      {format(log.createdAt, "MMM d, HH:mm")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
