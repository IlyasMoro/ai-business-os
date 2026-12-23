"use client";

import { usePathname } from "next/navigation";
import { TabBar } from "@/components/layout/tab-bar";

const TABS = [
  { href: "/dashboard/crm", label: "Customers", adminOnly: false },
  { href: "/dashboard/crm/deals", label: "Deals", adminOnly: false },
  { href: "/dashboard/crm/reminders", label: "Reminders", adminOnly: false },
  { href: "/dashboard/crm/sequences", label: "Sequences", adminOnly: false },
  { href: "/dashboard/crm/rules", label: "Rules", adminOnly: true },
  { href: "/dashboard/crm/report", label: "Sales report", adminOnly: false },
  { href: "/dashboard/crm/settings", label: "Settings", adminOnly: true },
] as const;

const TAB_PATHS: readonly string[] = TABS.map((t) => t.href);

/**
 * The CRM's heading and tabs, kept by the CRM layout so they stay put while
 * you move between views: only the content below changes, and the underline moves the moment you click.
 * Pages for one record (a customer, a deal) have no tabs and show as they are.
 * Rules and Settings show for owners and admins only.
 */
export function CrmShell({ isAdmin, children }: { isAdmin: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  if (!TAB_PATHS.includes(pathname)) return <>{children}</>;

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">CRM</h1>
      <TabBar label="CRM" tabs={TABS.filter((tab) => isAdmin || !tab.adminOnly)} className="mt-3" />
      <div key={pathname} className="page-swap mt-5">
        {children}
      </div>
    </div>
  );
}
