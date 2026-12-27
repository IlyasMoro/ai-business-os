import { Suspense } from "react";
import { NavProgress } from "@/components/layout/nav-progress";
import { SettingsShell } from "@/components/settings/settings-shell";
import { cookies, headers } from "next/headers";
import { formatDate } from "@/lib/utils";
import Link from "next/link";
import { getCurrentUser, verifySession } from "@/lib/dal";
import { hiddenByRole } from "@/lib/company-roles";
import { canOpenModule, moduleOfPath } from "@/lib/role-access";
import { db } from "@/lib/db";
import { getNotifications } from "@/lib/notifications";
import { isPlatformAdmin } from "@/lib/platform-admin";
import { checkSubscriptionAccess } from "@/lib/subscription-access";
import { getReturnPolicy } from "@/lib/returns-policy";
import { getMrpSettings } from "@/lib/mrp";
import { getEdiSettings } from "@/lib/edi/settings";
import { getControllingSettings } from "@/lib/controlling";
import { getBranchContext } from "@/lib/branches";
import { getCompanyPlan } from "@/lib/plan-limits";
import { FEATURE_MIN_PLAN, planAllows, type PlanFeature } from "@/lib/plans";
import { AppReady } from "@/components/offline/app-ready";
import { Sidebar, SIDEBAR_COOKIE } from "@/components/layout/sidebar";
import { getNavBadges } from "@/lib/nav-badges";
import { CopilotPanel } from "@/components/assistant/copilot-panel";
import { BottomNav } from "@/components/layout/bottom-nav";
import { Topbar } from "@/components/layout/topbar";
import { SubscriptionBlocked } from "@/components/billing/subscription-blocked";

const currentMinute = () => Math.floor(Date.now() / 60_000);

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  const [notifications, subscription, returnPolicy, mrpSettings, ediSettings, controlling, branchCtx, plan] = await Promise.all([
    getNotifications(user.companyId, user.role === "OWNER"),
    db.subscription.findUnique({ where: { companyId: user.companyId } }),
    getReturnPolicy(user.companyId),
    getMrpSettings(user.companyId),
    getEdiSettings(user.companyId),
    getControllingSettings(user.companyId),
    getBranchContext(),
    getCompanyPlan(user.companyId),
  ]);
  // Modules a company role can't open are left out of the menu and search.
  const session = await verifySession();
  const { access: roleAccess, disabledModules } = session;
  // The bell only lists work in modules this member can open: a cashier
  // never sees overdue invoices.
  const visibleNotifications = notifications.filter((n) => {
    const key = moduleOfPath(n.href);
    return !key || canOpenModule(session, key);
  });
  const hiddenHrefs = [
    ...hiddenByRole(roleAccess),
    // Switched off on Settings > Modules.
    ...disabledModules.map((key) => `/dashboard/${key}`),
    ...(returnPolicy.enabled ? [] : ["/dashboard/returns"]),
    ...(mrpSettings.enabled ? [] : ["/dashboard/mrp"]),
    // Unset EDI stays visible so it can be set up; only an explicit off hides it.
    ...(ediSettings && !ediSettings.enabled ? ["/dashboard/edi"] : []),
    ...(controlling.enabled ? [] : ["/dashboard/controlling"]),
    // Transfers only make sense once there is somewhere to move stock to.
    ...(branchCtx.branches.filter((b) => b.active).length > 1 ? [] : ["/dashboard/transfers"]),
  ];
  // Modules a plan lacks stay in the menu, labelled with the plan that has them.
  const lockedHrefs = (Object.keys(FEATURE_MIN_PLAN) as PlanFeature[])
    .filter((feature) => !planAllows(plan, feature))
    .map((feature) => `/dashboard/${feature}`);
  const platformAdmin = isPlatformAdmin(user.email);
  const [badges, cookieStore] = await Promise.all([getNavBadges(user.companyId, branchCtx.viewBranchId, platformAdmin), cookies()]);
  const sidebarCollapsed = cookieStore.get(SIDEBAR_COOKIE)?.value === "collapsed";

  const headersList = await headers();
  const pathname = headersList.get("x-pathname") ?? "";
  const onBillingPage = pathname.startsWith("/dashboard/billing");
  const access = onBillingPage ? { blocked: false as const } : await checkSubscriptionAccess(user.companyId);

  // The week before two step sign in is needed: one line, not on the page it leads to.
  const dueTwoStep = session.twoStep.kind === "tell" || session.twoStep.kind === "soon" ? session.twoStep.due : null;
  const copilot = !access.blocked && canOpenModule(session, "assistant");

  return (
    <div className="app-text flex min-h-screen">
      <AppReady />
      <Sidebar
        role={user.role}
        isPlatformAdmin={platformAdmin}
        hiddenHrefs={hiddenHrefs}
        lockedHrefs={lockedHrefs}
        badges={badges}
        initialCollapsed={sidebarCollapsed}
      />
      <Suspense>
        <NavProgress />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          companyName={user.company.name}
          userName={user.name}
          email={user.email}
          role={user.role}
          isPlatformAdmin={platformAdmin}
          hiddenHrefs={hiddenHrefs}
          lockedHrefs={lockedHrefs}
          badges={badges}
          notifications={visibleNotifications}
          subscription={subscription}
          copilot={copilot}
          now={currentMinute()}
          agenda={!access.blocked && canOpenModule(session, "calendar")}
          branch={{
            options: branchCtx.branches.filter((b) => b.active || b.id === branchCtx.viewBranchId).map(({ id, name, code }) => ({ id, name, code })),
            currentId: branchCtx.viewBranchId,
            locked: !branchCtx.canSwitch,
          }}
        />
        <main className="flex-1 overflow-y-auto p-4 pb-24 sm:p-6">
          {/* Every page sits in one centred frame, so wide screens keep equal
              space on both sides. See PAGE WIDTHS in globals.css. */}
          {dueTwoStep && pathname !== "/dashboard/account" && (
            <p role="status" className="page-frame mb-4 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-4 py-2.5 text-sm text-amber-100 light:border-amber-300 light:bg-amber-50 light:text-amber-900">
              Switch on two step sign in before {formatDate(dueTwoStep)}, to keep your company&apos;s money and wages safe.{" "}
              <Link href="/dashboard/account#two-factor" className="font-semibold underline underline-offset-2">
                Set it up
              </Link>
            </p>
          )}
          <div className="page-stage page-frame">{access.blocked ? <SubscriptionBlocked reason={access.reason} /> : <SettingsShell role={user.role}>{children}</SettingsShell>}</div>
        </main>
        <BottomNav hiddenHrefs={hiddenHrefs} badges={badges} copilot={copilot} />
      </div>
      {copilot && <CopilotPanel companyName={user.company.name} />}
    </div>
  );
}
