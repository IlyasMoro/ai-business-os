"use client";

import { usePathname } from "next/navigation";
import { navSettings, type Role } from "@/components/layout/nav-config";
import { TabBar } from "@/components/layout/tab-bar";

/** The settings tabs, kept by the dashboard layout above the settings pages
 * (Company, Modules, Branches, Team, Integrations, Billing). They have
 * addresses of their own, so no folder layout could hold the tabs. */
export function SettingsShell({ role, children }: { role: Role; children: React.ReactNode }) {
  const pathname = usePathname();
  const tabs = navSettings.filter((t) => !t.roles || t.roles.includes(role));
  // Security has three views of its own under the same tab.
  const at = pathname.startsWith("/dashboard/security/") ? "/dashboard/security" : pathname;
  if (!tabs.some((t) => t.href === at)) return <>{children}</>;
  return (
    <>
      <div className="page-settings mb-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Settings</p>
        <TabBar label="Settings" tabs={tabs} at={at} className="mt-2" />
      </div>
      <div key={pathname} className="page-swap">
        {children}
      </div>
    </>
  );
}
