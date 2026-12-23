"use client";

import { usePathname } from "next/navigation";
import { TabBar } from "@/components/layout/tab-bar";

const TABS = [
  { href: "/dashboard/controlling", label: "Overview" },
  { href: "/dashboard/controlling/cost-centers", label: "Cost centers" },
  { href: "/dashboard/controlling/orders", label: "Internal orders" },
  { href: "/dashboard/controlling/allocations", label: "Allocations" },
  { href: "/dashboard/controlling/profitability", label: "Profitability" },
  { href: "/dashboard/controlling/settings", label: "Settings" },
];

/** Controlling's tabs, kept by its layout. One cost center or order has no tabs. */
export function ControllingShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (!TABS.some((t) => t.href === pathname)) return <>{children}</>;
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Controlling</p>
      <TabBar label="Controlling" tabs={TABS} className="mb-6 mt-2" />
      <div key={pathname} className="page-swap">
        {children}
      </div>
    </div>
  );
}
