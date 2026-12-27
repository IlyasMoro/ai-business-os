import Link from "next/link";
import { SectionTabs } from "@/components/layout/section-tabs";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { branchWhere } from "@/lib/branches";
import type { Prisma } from "@/generated/prisma/client";
import { DonutChart } from "@/components/dash-viz/donut-chart";
import { AnimatedCounter } from "@/components/dash-viz/animated-counter";
import { TrendChart } from "@/components/dash-viz/trend-chart";
import { ChangeBadge } from "@/components/dash-viz/change-badge";
import { VIZ } from "@/components/dash-viz/colors";
import { KpiCard } from "@/components/dash-viz/kpi-card";
import { StatusBadge } from "@/components/ui-dark/badge";
import { CURRENCY_PREFIX, formatDate, formatCurrency } from "@/lib/utils";
import { parsePage, PAGE_SIZE } from "@/lib/pagination";
import { subMonths, startOfMonth, endOfMonth, format } from "date-fns";
import { Plus, Search, ChevronLeft, ChevronRight, Download, ShoppingCart, Wallet, Clock } from "@/components/ui/icons";
import { EmptyState } from "@/components/ui-dark/empty-state";
import { buttonStyles } from "@/components/ui-dark/button";
import { fieldStyles } from "@/components/ui-dark/input";

export const metadata = { title: "Sales" };

const statusOrder = ["PENDING", "CONFIRMED", "FULFILLED", "CANCELLED"] as const;
const statusColor: Record<(typeof statusOrder)[number], string> = {
  PENDING: VIZ.amber,
  CONFIRMED: VIZ.blue,
  FULFILLED: VIZ.emerald,
  CANCELLED: VIZ.red,
};

function salesHref(page: number, q?: string) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/dashboard/sales?${qs}` : "/dashboard/sales";
}

export default async function SalesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string }>;
}) {
  const { page: pageParam, q } = await searchParams;
  const page = parsePage(pageParam);
  const session = await verifySession();
  const inBranch = await branchWhere();

  const where: Prisma.OrderWhereInput = {
    companyId: session.companyId,
    ...inBranch,
    // Matches the order number (SO0012) or the customer's name.
    ...(q
      ? {
          OR: [
            { orderNumber: { contains: q.trim(), mode: "insensitive" } },
            { customer: { name: { contains: q.trim(), mode: "insensitive" } } },
          ],
        }
      : {}),
  };

  const [orders, totalCount, statusGroups] = await Promise.all([
    db.order.findMany({
      where,
      include: { customer: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.order.count({ where }),
    db.order.groupBy({ by: ["status"], where: { companyId: session.companyId, ...inBranch }, _count: { _all: true }, _sum: { totalAmount: true } }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const statusMap = new Map(statusGroups.map((g) => [g.status, g._count._all]));
  const totalAll = statusGroups.reduce((s, g) => s + g._count._all, 0);
  const totalValue = statusGroups.reduce((s, g) => s + (g._sum.totalAmount ?? 0), 0);

  const sixMonthsAgo = startOfMonth(subMonths(new Date(), 5));
  const ordersForTrend = await db.order.findMany({
    where: { companyId: session.companyId, ...inBranch, createdAt: { gte: sixMonthsAgo } },
    select: { createdAt: true, totalAmount: true },
  });
  const monthlyValueTrend = Array.from({ length: 6 }).map((_, i) => {
    const monthStart = startOfMonth(subMonths(new Date(), 5 - i));
    const monthEnd = endOfMonth(monthStart);
    return ordersForTrend
      .filter((o) => o.createdAt >= monthStart && o.createdAt <= monthEnd)
      .reduce((s, o) => s + o.totalAmount, 0);
  });

  // This month so far against the same days of last month: a part month
  // against a whole one always looks like a drop.
  const lastMonth = subMonths(new Date(), 1);
  const sameDaysLastMonth = ordersForTrend
    .filter((o) => o.createdAt >= startOfMonth(lastMonth) && o.createdAt <= lastMonth)
    .reduce((s, o) => s + o.totalAmount, 0);

  const trendPoints = monthlyValueTrend.map((value, i) => {
    const month = subMonths(new Date(), 5 - i);
    return { label: format(month, "MMM"), longLabel: format(month, "MMMM yyyy"), value };
  });

  const pendingCount = statusMap.get("PENDING") ?? 0;
  const openCount = pendingCount + (statusMap.get("CONFIRMED") ?? 0);
  const monthLabels = trendPoints.map((t) => t.longLabel);

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Sales</h1>
      <SectionTabs section="Sales" />
      <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="sr-only">Orders</h2>
          <p className="mt-1 text-sm text-slate-400 light:text-slate-500">
            {totalCount} order{totalCount === 1 ? "" : "s"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:justify-end">
          <form method="GET" className="relative w-full min-w-48 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute z-10 left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input aria-label="Search by number or customer"
              type="search"
              autoComplete="off"
              name="q"
              placeholder="Number or customer..."
              defaultValue={q}
              className={fieldStyles("pl-9")}
            />
          </form>
          <a
            href="/api/export/orders"
            className={buttonStyles("secondary")}
          >
            <Download className="h-4 w-4" />
            Export CSV
          </a>
          <Link href="/dashboard/sales/scan" className={buttonStyles("secondary")}>
            Scan
          </Link>
          <Link
            href="/dashboard/sales/new"
            className={buttonStyles("primary")}
          >
            <Plus className="h-4 w-4" />
            New order
          </Link>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Order value this month"
          value={monthlyValueTrend[5]}
          prefix={CURRENCY_PREFIX}
          icon={Wallet}
          color={VIZ.emerald}
          trend={monthlyValueTrend}
          trendLabels={monthLabels}
        />
        <KpiCard label="Open orders" value={openCount} icon={ShoppingCart} color={VIZ.blue} hint="Pending or confirmed, not yet fulfilled" />
        <KpiCard
          label="Waiting to confirm"
          value={pendingCount}
          icon={Clock}
          color={VIZ.amber}
          hint={pendingCount > 0 ? "Confirm them to reserve the stock" : "Nothing waiting"}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="flex flex-col rounded-2xl border border-white/[0.09] light:border-white/80 p-5 lg:col-span-1 glass">
          <p className="text-sm text-slate-400 light:text-slate-500">Total order value</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-50 light:text-slate-900">
            <AnimatedCounter value={totalValue} prefix={CURRENCY_PREFIX} decimals={0} />
          </p>
          <div className="mt-2">
            <ChangeBadge values={[sameDaysLastMonth, monthlyValueTrend[5]]} period="same days last month" />
          </div>
          {monthlyValueTrend.some((v) => v > 0) ? (
            <div className="mt-4 flex-1">
              <TrendChart data={trendPoints} color={VIZ.blue} currency title="Order value by month, last 6 months" />
            </div>
          ) : (
            <p className="mt-4 text-sm text-slate-500">No activity in the last 6 months yet.</p>
          )}
        </div>
        <div className="rounded-2xl border border-white/[0.09] light:border-white/80 p-6 lg:col-span-2 glass">
          <div className="flex flex-col items-center gap-8 sm:flex-row sm:items-start sm:justify-center">
            <DonutChart
              title="Orders by status"
              centerValue={String(totalAll)}
              centerLabel="orders"
              slices={statusOrder.map((status) => ({
                label: status.charAt(0) + status.slice(1).toLowerCase(),
                value: statusMap.get(status) ?? 0,
                color: statusColor[status],
              }))}
            />
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 glass">
        {orders.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title={q ? "No orders match your search" : "No orders yet"}
            description={q ? "Try a different search term, or clear it to see everything." : "Create an order to start selling to your customers."}
            action={q ? { href: "/dashboard/sales", label: "Clear search", variant: "secondary" } : { href: "/dashboard/sales/new", label: "New order" }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/[0.06] light:border-slate-200 text-left text-slate-500">
                  <th className="px-5 py-3 font-medium">Order</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Total</th>
                  <th className="px-5 py-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id} className="border-b border-white/[0.04] last:border-0">
                    <td className="px-5 py-3">
                      <Link
                        href={`/dashboard/sales/${order.id}`}
                        className="tabular-nums font-semibold text-slate-50 light:text-slate-900 hover:text-blue-400"
                      >
                        {order.orderNumber}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-slate-300 light:text-slate-600">{order.customer.name}</td>
                    <td className="px-5 py-3">
                      <StatusBadge status={order.status} color={statusColor[order.status]} />
                    </td>
                    <td className="px-5 py-3 tabular-nums text-slate-300 light:text-slate-600">
                      {formatCurrency(order.totalAmount)}
                    </td>
                    <td className="px-5 py-3 text-slate-400 light:text-slate-500">
                      {formatDate(order.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-white/[0.06] light:border-slate-200 px-5 py-3">
            <p className="text-sm text-slate-500">
              Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-2">
              {page > 1 ? (
                <Link
                  href={salesHref(page - 1, q)}
                  className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-300 light:text-slate-600 transition-colors hover:bg-white/5"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </Link>
              ) : (
                <span className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-700 light:text-slate-300">
                  <ChevronLeft className="h-4 w-4" />
                  Previous
                </span>
              )}
              {page < totalPages ? (
                <Link
                  href={salesHref(page + 1, q)}
                  className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-300 light:text-slate-600 transition-colors hover:bg-white/5"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </Link>
              ) : (
                <span className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-sm text-slate-700 light:text-slate-300">
                  Next
                  <ChevronRight className="h-4 w-4" />
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
