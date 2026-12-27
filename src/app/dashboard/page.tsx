import Link from "next/link";
import { APP_TIME_ZONE, CURRENCY_PREFIX, formatDayMonth } from "@/lib/utils";
import { Suspense } from "react";
import { getCurrentUser, hasRole, verifySession } from "@/lib/dal";
import { canOpenModule, type ModuleKey } from "@/lib/role-access";
import { MyWorkDashboard } from "@/components/dashboard/my-work";
import { CopilotMark } from "@/components/brand/copilot-mark";
import { GreetingStrip, type AttentionItem } from "@/components/dashboard/greeting-strip";
import { db } from "@/lib/db";
import { branchWhere, getCompanyBranches } from "@/lib/branches";
import { auditHref, formatAuditAction, formatAuditDetails } from "@/lib/audit-format";
import { lowStockAt } from "@/lib/stock";
import { startSteps } from "@/lib/start-steps";
import { getAgendaItems } from "@/lib/agenda";
import { ErrorBanner } from "@/components/ui/error-banner";
import { KpiCard, type KpiChange } from "@/components/dash-viz/kpi-card";
import { RingGauge } from "@/components/dash-viz/ring-gauge";
import { DonutChart } from "@/components/dash-viz/donut-chart";
import { ActivityTimeline, type TimelineItem } from "@/components/dash-viz/activity-timeline";
import { VIZ } from "@/components/dash-viz/colors";
import { SpotlightCard } from "@/components/dash-viz/spotlight-card";
import { AnimatedCounter } from "@/components/dash-viz/animated-counter";
import { lastSevenDays, SetupSteps, WeekReceived, type SetupStep } from "@/components/dashboard/greeting-side";
import { dashboardHeadline } from "@/lib/dashboard-headline";
import { markOverdueInvoices } from "@/lib/invoice-number";
import { balanceDue } from "@/lib/invoice-rules";
import { formatQty } from "@/lib/quantity";
import { subMonths, startOfMonth, endOfMonth, format, formatDistanceToNow } from "date-fns";
import { BarChart3, Users, ShoppingCart, Boxes, Receipt, LifeBuoy, FolderKanban, Wallet, TrendingDown, Megaphone, Truck, UserSquare2, CalendarClock, FileText, CheckSquare, Banknote, BellRing, Handshake } from "@/components/ui/icons";

export const metadata = { title: "Dashboard" };

function monthBuckets(count: number) {
  return Array.from({ length: count }).map((_, i) => startOfMonth(subMonths(new Date(), count - 1 - i)));
}

function runningTotals(monthlyCounts: number[], startingBase: number): number[] {
  return monthlyCounts.reduce<number[]>((acc, count) => {
    const previous = acc.length > 0 ? acc[acc.length - 1] : startingBase;
    acc.push(previous + count);
    return acc;
  }, []);
}

/** Percentage change vs. the previous period. Null (rendered as "New")
 * when the previous period was zero, since a percentage would be
 * meaningless (division by zero) rather than actually informative. */
function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  // Divide by the size of last period's figure, so going from a loss to a
  // profit reads as up, not down.
  return ((current - previous) / Math.abs(previous)) * 100;
}

const AGENDA_ICON = {
  event: CalendarClock,
  invoice: FileText,
  task: CheckSquare,
  project: FolderKanban,
  payroll: Banknote,
  reminder: BellRing,
  deal: Handshake,
  leave: UserSquare2,
} as const;

function WidgetsSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-32 rounded-2xl border border-white/[0.09] light:border-white/80 glass" />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-32 rounded-2xl border border-white/[0.09] light:border-white/80 glass" />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-20 rounded-xl border border-white/[0.09] light:border-white/80 glass" />
        ))}
      </div>
      <div className="mt-6 h-64 rounded-2xl border border-white/[0.09] light:border-white/80 glass" />
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        <div className="h-64 rounded-2xl border border-white/[0.09] light:border-white/80 glass" />
        <div className="h-64 rounded-2xl border border-white/[0.09] light:border-white/80 glass" />
        <div className="h-64 rounded-2xl border border-white/[0.09] light:border-white/80 glass" />
      </div>
    </div>
  );
}

export default async function DashboardOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const [user, session] = await Promise.all([getCurrentUser(), verifySession()]);
  const can = (key: ModuleKey) => canOpenModule(session, key);
  // Company revenue, costs and profit are only for people who can open the
  // books or the reports; everyone else gets their own work instead.
  const seesCompanyMoney = can("accounting") || can("reports");
  const firstName = user.name.trim().split(" ")[0] || user.name;

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <ErrorBanner code={error} />

      <Suspense fallback={<WidgetsSkeleton />}>
        {seesCompanyMoney ? (
          <DashboardWidgets companyId={user.companyId} firstName={firstName} can={can} isOwner={session.role === "OWNER"} isManager={hasRole(session, ["OWNER", "ADMIN"])} />
        ) : (
          <MyWorkDashboard companyId={user.companyId} userId={user.id} email={user.email} firstName={firstName} can={can} />
        )}
      </Suspense>
    </div>
  );
}

/** Midnight today in the app's time zone (South Africa has no daylight
 * saving, so the offset is always +02:00). */
function startOfToday(now: Date) {
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE }).format(now);
  return new Date(`${day}T00:00:00+02:00`);
}

async function DashboardWidgets({
  companyId,
  firstName,
  can,
  isOwner,
  isManager,
}: {
  companyId: string;
  firstName: string;
  can: (key: ModuleKey) => boolean;
  isOwner: boolean;
  isManager: boolean;
}) {
  const now = new Date();
  const todayStart = startOfToday(now);
  // Invoices whose due date has passed count as overdue from here on.
  const [inBranch] = await Promise.all([branchWhere(), markOverdueInvoices(companyId)]);
  const sixMonthsAgo = startOfMonth(subMonths(now, 5));
  const months = monthBuckets(6);
  const monthLabels = months.map((m) => format(m, "MMM yyyy"));
  const currentMonthStart = startOfMonth(now);
  const previousMonthStart = startOfMonth(subMonths(now, 1));
  const previousMonthEnd = endOfMonth(subMonths(now, 1));
  const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const [
    customerCount,
    openOrderCount,
    products,
    outstandingInvoiceCount,
    openTicketCount,
    openPurchaseOrderCount,
    employeeCount,
    activeCampaignCount,
    incomeTx,
    expenseTx,
    projectsForTrend,
    customersForTrend,
    campaignsForTrend,
    projectStatusGroups,
    taskStatusGroups,
    invoiceStatusGroups,
    customerStatusGroups,
    recentAiActions,
    recentAuditLogs,
    agendaItems,
    todayOrderCount,
    pendingApprovalCount,
    overdueInvoices,
    oldestTicket,
    productCount,
    warningCount,
  ] = await Promise.all([
    db.customer.count({ where: { companyId } }),
    db.order.count({ where: { companyId, ...inBranch, status: { in: ["PENDING", "CONFIRMED"] } } }),
    lowStockAt(companyId, inBranch.branchId ?? null),
    db.invoice.count({ where: { companyId, ...inBranch, status: { in: ["SENT", "OVERDUE"] } } }),
    db.ticket.count({ where: { companyId, status: { in: ["OPEN", "IN_PROGRESS"] } } }),
    db.purchaseOrder.count({ where: { companyId, ...inBranch, status: { in: ["DRAFT", "ORDERED"] } } }),
    db.employee.count({ where: { companyId, ...inBranch, status: "ACTIVE" } }),
    db.campaign.count({ where: { companyId, status: "ACTIVE" } }),
    db.transaction.findMany({
      where: { companyId, ...inBranch, type: "INCOME", date: { gte: sixMonthsAgo } },
      select: { amount: true, date: true },
    }),
    db.transaction.findMany({
      where: { companyId, ...inBranch, type: "EXPENSE", date: { gte: sixMonthsAgo } },
      select: { amount: true, date: true },
    }),
    db.project.findMany({
      where: { companyId, createdAt: { gte: sixMonthsAgo } },
      select: { createdAt: true },
    }),
    db.customer.findMany({
      where: { companyId, createdAt: { gte: sixMonthsAgo } },
      select: { createdAt: true },
    }),
    db.campaign.findMany({
      where: { companyId, createdAt: { gte: sixMonthsAgo } },
      select: { createdAt: true },
    }),
    db.project.groupBy({ by: ["status"], where: { companyId }, _count: { _all: true } }),
    db.task.groupBy({
      by: ["status"],
      where: { project: { companyId, status: "ACTIVE" } },
      _count: { _all: true },
    }),
    db.invoice.groupBy({ by: ["status"], where: { companyId, ...inBranch }, _count: { _all: true } }),
    db.customer.groupBy({ by: ["status"], where: { companyId }, _count: { _all: true } }),
    db.aiAction.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, summary: true, status: true, createdAt: true, requestedBy: { select: { name: true } } },
    }),
    db.auditLog.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        metadata: true,
        createdAt: true,
        userName: true,
        user: { select: { name: true } },
      },
    }),
    getAgendaItems(companyId, { to: sevenDaysFromNow, take: 10 }),
    db.order.count({ where: { companyId, ...inBranch, createdAt: { gte: todayStart } } }),
    db.aiAction.count({ where: { companyId, status: "PENDING" } }),
    can("invoicing")
      ? db.invoice.findMany({
          where: { companyId, ...inBranch, status: "OVERDUE" },
          orderBy: { dueDate: "asc" },
          select: { dueDate: true, totalAmount: true, amountPaid: true, amountCredited: true, customer: { select: { name: true } } },
        })
      : null,
    can("support")
      ? db.ticket.findFirst({ where: { companyId, status: { in: ["OPEN", "IN_PROGRESS"] } }, orderBy: { createdAt: "asc" }, select: { subject: true } })
      : null,
    db.product.count({ where: { companyId } }),
    isOwner ? db.fraudAlert.count({ where: { companyId, status: "OPEN", level: "HIGH" } }) : 0,
  ]);

  const lowStockCount = new Set(products.map((r) => r.productId)).size;
  const projectStatusMap = new Map(projectStatusGroups.map((g) => [g.status, g._count._all]));
  const activeCount = projectStatusMap.get("ACTIVE") ?? 0;
  const completedCount = projectStatusMap.get("COMPLETED") ?? 0;
  const onHoldCount = projectStatusMap.get("ON_HOLD") ?? 0;
  const totalProjects = activeCount + completedCount + onHoldCount;
  const completionRatio = totalProjects > 0 ? (completedCount / totalProjects) * 100 : null;

  const snapshot = { customerCount, openOrderCount, lowStockCount, outstandingInvoiceCount, openTicketCount, activeProjectCount: activeCount };

  // ---- Financials: revenue, expenses, net profit, each with a 6 month
  // trend and a this-month-vs-last-month percentage change. ----
  const totalRevenue = incomeTx.reduce((s, t) => s + t.amount, 0);
  const totalExpenses = expenseTx.reduce((s, t) => s + t.amount, 0);
  const netProfit = totalRevenue - totalExpenses;

  const revenueTrend = months.map((m) =>
    incomeTx.filter((t) => t.date >= m && t.date <= endOfMonth(m)).reduce((s, t) => s + t.amount, 0)
  );
  const expenseTrend = months.map((m) =>
    expenseTx.filter((t) => t.date >= m && t.date <= endOfMonth(m)).reduce((s, t) => s + t.amount, 0)
  );
  const profitTrend = revenueTrend.map((rev, i) => rev - expenseTrend[i]);

  // This month so far against the same days of last month, so the 7th
  // isn't compared with a whole month and always look like a drop.
  const samePointLastMonth = new Date(Math.min(subMonths(new Date(), 1).getTime(), previousMonthEnd.getTime()));
  const revenueThisMonth = incomeTx.filter((t) => t.date >= currentMonthStart).reduce((s, t) => s + t.amount, 0);
  const revenueLastMonth = incomeTx
    .filter((t) => t.date >= previousMonthStart && t.date <= samePointLastMonth)
    .reduce((s, t) => s + t.amount, 0);
  const expensesThisMonth = expenseTx.filter((t) => t.date >= currentMonthStart).reduce((s, t) => s + t.amount, 0);
  const expensesLastMonth = expenseTx
    .filter((t) => t.date >= previousMonthStart && t.date <= samePointLastMonth)
    .reduce((s, t) => s + t.amount, 0);

  const revenueChange: KpiChange = { pct: pctChange(revenueThisMonth, revenueLastMonth), label: "vs same days last month" };
  const expensesChange: KpiChange = {
    pct: pctChange(expensesThisMonth, expensesLastMonth),
    label: "vs same days last month",
    goodIsUp: false,
  };
  const profitChange: KpiChange = {
    pct: pctChange(revenueThisMonth - expensesThisMonth, revenueLastMonth - expensesLastMonth),
    label: "vs same days last month",
  };

  // ---- Growth: active projects, total customers, active campaigns —
  // counts are cumulative totals, so "change" compares how many were
  // newly added this month vs last month, rather than the total itself
  // (which almost never shrinks and would make the badge meaningless). ----
  const projectsPerMonth = months.map(
    (m) => projectsForTrend.filter((p) => p.createdAt >= m && p.createdAt <= endOfMonth(m)).length
  );
  const projectsCumulative = runningTotals(projectsPerMonth, snapshot.activeProjectCount - projectsForTrend.length);
  const newProjectsThisMonth = projectsForTrend.filter((p) => p.createdAt >= currentMonthStart).length;
  const newProjectsLastMonth = projectsForTrend.filter(
    (p) => p.createdAt >= previousMonthStart && p.createdAt <= samePointLastMonth
  ).length;

  const customersPerMonth = months.map(
    (m) => customersForTrend.filter((c) => c.createdAt >= m && c.createdAt <= endOfMonth(m)).length
  );
  const customersCumulative = runningTotals(customersPerMonth, snapshot.customerCount - customersForTrend.length);
  const newCustomersThisMonth = customersForTrend.filter((c) => c.createdAt >= currentMonthStart).length;
  const newCustomersLastMonth = customersForTrend.filter(
    (c) => c.createdAt >= previousMonthStart && c.createdAt <= samePointLastMonth
  ).length;

  const campaignsPerMonth = months.map(
    (m) => campaignsForTrend.filter((c) => c.createdAt >= m && c.createdAt <= endOfMonth(m)).length
  );
  const campaignsCumulative = runningTotals(campaignsPerMonth, activeCampaignCount - campaignsForTrend.length);
  const newCampaignsThisMonth = campaignsForTrend.filter((c) => c.createdAt >= currentMonthStart).length;
  const newCampaignsLastMonth = campaignsForTrend.filter(
    (c) => c.createdAt >= previousMonthStart && c.createdAt <= samePointLastMonth
  ).length;

  const projectsChange: KpiChange = {
    pct: pctChange(newProjectsThisMonth, newProjectsLastMonth),
    label: "new projects vs same days last month",
    neutral: true,
  };
  const customersChange: KpiChange = {
    pct: pctChange(newCustomersThisMonth, newCustomersLastMonth),
    label: "new customers vs same days last month",
    neutral: true,
  };
  const campaignsChange: KpiChange = {
    pct: pctChange(newCampaignsThisMonth, newCampaignsLastMonth),
    label: "new campaigns vs same days last month",
    neutral: true,
  };

  const taskStatusMap = new Map(taskStatusGroups.map((g) => [g.status, g._count._all]));
  const totalActiveProjectTasks = taskStatusGroups.reduce((s, g) => s + g._count._all, 0);
  const doneTaskCount = taskStatusMap.get("DONE") ?? 0;
  const avgTaskCompletion = totalActiveProjectTasks > 0 ? (doneTaskCount / totalActiveProjectTasks) * 100 : null;

  const invoiceStatusMap = new Map(invoiceStatusGroups.map((g) => [g.status, g._count._all]));
  const paidCount = invoiceStatusMap.get("PAID") ?? 0;
  const sentCount = invoiceStatusMap.get("SENT") ?? 0;
  const overdueCount = invoiceStatusMap.get("OVERDUE") ?? 0;
  const collectibleTotal = paidCount + sentCount + overdueCount;
  const collectionRate = collectibleTotal > 0 ? (paidCount / collectibleTotal) * 100 : null;

  const customerStatusMap = new Map(customerStatusGroups.map((g) => [g.status, g._count._all]));
  const customerStatusRows = (["LEAD", "ACTIVE", "INACTIVE"] as const).map((status) => ({
    status,
    count: customerStatusMap.get(status) ?? 0,
  }));
  const totalCustomers = customerStatusRows.reduce((s, r) => s + r.count, 0);
  const customerStatusColor: Record<(typeof customerStatusRows)[number]["status"], string> = {
    LEAD: VIZ.amber,
    ACTIVE: VIZ.emerald,
    INACTIVE: VIZ.muted,
  };

  // Branch IDs in the activity log shown by name, as on Reports.
  const branchNames = new Map((await getCompanyBranches(companyId)).map((b) => [b.id, b.name]));
  const statusText = (status: string) => status.charAt(0) + status.slice(1).toLowerCase();

  const timelineItems: TimelineItem[] = [
    ...recentAiActions.map((a) => ({
      id: `ai-${a.id}`,
      title: a.summary,
      meta: `AI proposal · ${a.requestedBy.name} · ${statusText(a.status)}`,
      href: "/dashboard/assistant",
      when: formatDistanceToNow(a.createdAt, { addSuffix: true }),
      tone: (a.status === "EXECUTED"
        ? "emerald"
        : a.status === "REJECTED" || a.status === "FAILED"
          ? "red"
          : "amber") as TimelineItem["tone"],
      createdAt: a.createdAt,
    })),
    ...recentAuditLogs.map((l) => ({
      id: `audit-${l.id}`,
      title: formatAuditAction(l.action),
      meta: [formatAuditDetails(l.metadata, branchNames), `by ${l.user?.name ?? l.userName ?? "someone who left"}`].filter(Boolean).join(" · "),
      href: auditHref(l.entityType, l.entityId),
      when: formatDistanceToNow(l.createdAt, { addSuffix: true }),
      tone: "blue" as TimelineItem["tone"],
      createdAt: l.createdAt,
    })),
  ]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .slice(0, 8);

  const upcomingItems = agendaItems.filter((item) => item.date <= sevenDaysFromNow && (item.kind !== "leave" || item.until! >= now)).slice(0, 6);

  // Only the modules this member can open; a switched off module drops out.
  const secondaryStats = [
    { module: "sales", label: "Open orders", value: snapshot.openOrderCount, href: "/dashboard/sales", icon: ShoppingCart, alert: false },
    { module: "inventory", label: "Low stock", value: snapshot.lowStockCount, href: "/dashboard/inventory", icon: Boxes, alert: snapshot.lowStockCount > 0 },
    { module: "invoicing", label: "Outstanding invoices", value: snapshot.outstandingInvoiceCount, href: "/dashboard/invoicing", icon: Receipt, alert: snapshot.outstandingInvoiceCount > 0 },
    { module: "support", label: "Open tickets", value: snapshot.openTicketCount, href: "/dashboard/support", icon: LifeBuoy, alert: snapshot.openTicketCount > 0 },
    { module: "procurement", label: "Open purchase orders", value: openPurchaseOrderCount, href: "/dashboard/procurement", icon: Truck, alert: false },
    { module: "hr", label: "Employees", value: employeeCount, href: "/dashboard/hr", icon: UserSquare2, alert: false },
  ].filter((stat) => can(stat.module as ModuleKey));
  const growthTiles = [can("projects"), can("crm"), can("marketing")].filter(Boolean).length;

  const todaySales = incomeTx.filter((t) => t.date >= todayStart).reduce((s, t) => s + t.amount, 0);
  const attention: AttentionItem[] = ([
    can("invoicing") && { topic: "invoices", label: overdueCount === 1 ? "overdue invoice" : "overdue invoices", count: overdueCount, href: "/dashboard/invoicing", icon: Receipt, tone: "red" as const },
    can("inventory") && { topic: "stock", label: "low on stock", count: lowStockCount, href: "/dashboard/inventory", icon: Boxes, tone: "red" as const },
    { topic: "approvals", label: pendingApprovalCount === 1 ? "AI action to approve" : "AI actions to approve", count: pendingApprovalCount, href: "/dashboard/assistant", icon: CopilotMark, tone: "amber" as const },
    can("support") && { topic: "tickets", label: openTicketCount === 1 ? "open ticket" : "open tickets", count: openTicketCount, href: "/dashboard/support", icon: LifeBuoy, tone: "amber" as const },
  ] as (AttentionItem | false)[]).filter((item): item is AttentionItem => Boolean(item));
  // Until the basics are in, the card shows what to enter next.
  const guided = isManager ? await startSteps(companyId, can) : null;
  const setup: SetupStep[] = guided?.isNew ? guided.steps.filter((s) => !s.skipped).map((s) => ({ label: s.title, href: s.actions[0].href, done: s.done })) : [];
  const headline = dashboardHeadline({
    warnings: warningCount,
    overdue: overdueInvoices?.map((i) => ({ customer: i.customer.name, dueDate: i.dueDate, balance: balanceDue(i) })) ?? null,
    lowStock: can("inventory") ? { products: lowStockCount, example: products[0] ? `${products[0].productName}: ${formatQty(products[0].quantity)} left at ${products[0].branchName}.` : "" } : null,
    approvals: pendingApprovalCount,
    tickets: can("support") ? { count: openTicketCount, oldest: oldestTicket?.subject ?? null } : null,
    receivedToday: todaySales,
    ordersToday: can("sales") ? todayOrderCount : null,
    isNew: customerCount === 0 && productCount === 0 && can("crm"),
  });

  return (
    <>
      <GreetingStrip
        firstName={firstName}
        headline={headline}
        side={setup.some((step) => !step.done) ? <SetupSteps steps={setup} /> : <WeekReceived days={lastSevenDays(todayStart, incomeTx)} ordersToday={can("sales") ? todayOrderCount : null} />}
        attention={attention}
      />

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="sm:col-span-2">
        <KpiCard
          featured
          label="Revenue (6 months)"
          value={totalRevenue}
          prefix={CURRENCY_PREFIX}
          decimals={0}
          icon={Wallet}
          color={VIZ.emerald}
          trend={revenueTrend}
          trendLabels={monthLabels}
          change={revenueChange}
        />
        </div>
        <KpiCard
          label="Expenses (6 months)"
          value={totalExpenses}
          prefix={CURRENCY_PREFIX}
          decimals={0}
          icon={TrendingDown}
          color={VIZ.red}
          trend={expenseTrend}
          trendLabels={monthLabels}
          change={expensesChange}
        />
        <KpiCard
          label="Net profit (6 months)"
          value={netProfit}
          prefix={CURRENCY_PREFIX}
          decimals={0}
          // The Reports icon from the menu, where profit over time lives.
          icon={BarChart3}
          color={VIZ.blue}
          trend={profitTrend}
          trendLabels={monthLabels}
          change={profitChange}
        />
      </div>

      {growthTiles > 0 && <div className={`mt-4 grid grid-cols-1 gap-4 ${growthTiles === 3 ? "sm:grid-cols-3" : growthTiles === 2 ? "sm:grid-cols-2" : ""}`}>
        {can("projects") && <KpiCard
          label="Active projects"
          value={activeCount}
          icon={FolderKanban}
          color={VIZ.blue}
          trend={projectsCumulative}
          trendLabels={monthLabels}
          change={projectsChange}
        />}
        {can("crm") && <KpiCard
          label="Total customers"
          value={snapshot.customerCount}
          icon={Users}
          color={VIZ.violet}
          trend={customersCumulative}
          trendLabels={monthLabels}
          change={customersChange}
        />}
        {can("marketing") && <KpiCard
          label="Active campaigns"
          value={activeCampaignCount}
          icon={Megaphone}
          color={VIZ.cyan}
          trend={campaignsCumulative}
          trendLabels={monthLabels}
          change={campaignsChange}
        />}
      </div>}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {secondaryStats.map((stat) => (
          <Link key={stat.label} href={stat.href} className="block h-full">
            {/* Number and icon on top, label below: long labels wrap freely and every tile keeps the same height. */}
            <SpotlightCard
              color={stat.alert ? VIZ.amber : VIZ.blue}
              className="flex h-full flex-col rounded-xl border border-white/[0.09] light:border-white/80 p-4 glass"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xl font-semibold text-slate-50 light:text-slate-900">
                  <AnimatedCounter value={stat.value} duration={900} />
                </p>
                <stat.icon className={`mt-1 h-4 w-4 shrink-0 ${stat.alert ? "text-amber-500" : "text-slate-500"}`} />
              </div>
              <p className="mt-1 flex items-center gap-1.5 text-xs font-medium leading-snug text-slate-300 light:text-slate-600">
                {stat.label}
              </p>
            </SpotlightCard>
          </Link>
        ))}
      </div>

      <div className="digital-grid mt-6 rounded-2xl border border-white/[0.09] light:border-white/80 p-6 glass">
        <h2 className="text-sm font-semibold text-slate-50 light:text-slate-900">Performance rings</h2>
        <div className="mt-4 flex flex-wrap justify-around gap-6">
          {can("projects") && <RingGauge
            label="Project completion"
            pct={completionRatio}
            detail={`${completedCount} of ${totalProjects} completed`}
            emptyText="No projects yet"
            color={VIZ.cyan}
          />}
          {can("projects") && <RingGauge
            label="Task progress"
            pct={avgTaskCompletion}
            detail={`${doneTaskCount} of ${totalActiveProjectTasks} tasks done`}
            emptyText="No tasks in active projects"
            color={VIZ.cyan}
          />}
          {can("invoicing") && <RingGauge
            label="Invoice collection rate"
            pct={collectionRate}
            detail={`${paidCount} of ${collectibleTotal} invoices paid`}
            emptyText="No invoices sent yet"
            color={VIZ.cyan}
          />}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3 [&>*]:min-w-0">
        {/* Same interactive donut as the status breakdowns on Reports. */}
        {can("crm") && <div className="flex justify-center rounded-2xl border border-white/[0.09] light:border-white/80 p-6 glass">
          <DonutChart
            title="Customers by status"
            centerValue={String(totalCustomers)}
            centerLabel="customers"
            slices={customerStatusRows.map((row) => ({
              label: row.status.charAt(0) + row.status.slice(1).toLowerCase(),
              value: row.count,
              color: customerStatusColor[row.status],
            }))}
          />
        </div>}

        <div className="rounded-2xl border border-white/[0.09] light:border-white/80 p-6 glass">
          <h2 className="text-sm font-semibold text-slate-50 light:text-slate-900">Upcoming this week</h2>
          {upcomingItems.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Nothing due in the next 7 days.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {upcomingItems.map((item) => {
                const Icon = AGENDA_ICON[item.kind];
                const overdue = item.kind !== "leave" && item.date < now;
                const content = (
                  <div className="flex items-center gap-3">
                    <Icon className={`h-4 w-4 shrink-0 ${overdue ? "text-red-400" : "text-slate-500"}`} />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-50 light:text-slate-900">{item.title}</p>
                      <p className="text-xs text-slate-500">
                        {overdue ? "Overdue · " : ""}
                        {formatDayMonth(item.date)}
                      </p>
                    </div>
                  </div>
                );
                return (
                  <li key={`${item.kind}-${item.id}`}>
                    {item.href ? (
                      <Link href={item.href} className="block transition-colors hover:opacity-80">
                        {content}
                      </Link>
                    ) : (
                      content
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-white/[0.09] light:border-white/80 p-6 glass">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-50 light:text-slate-900">Recent activity</h2>
            {/* Rendered fresh on every visit, so this is the latest activity. */}
            <span className="flex items-center gap-1.5 tabular-nums text-[11px] uppercase tracking-widest text-emerald-400 light:text-emerald-600">
              <span aria-hidden className="relative flex h-1.5 w-1.5">
                <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75 motion-safe:animate-ping" />
                <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
              </span>
              Latest
            </span>
          </div>
          <div className="mt-4">
            <ActivityTimeline items={timelineItems} />
          </div>
        </div>
      </div>
    </>
  );
}
