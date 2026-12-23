"use client";

import { useState } from "react";
import Link from "next/link";
import { PanelLeftClose, PanelLeftOpen } from "@/components/ui/icons";
import { LogoBadge } from "@/components/brand/logo-badge";
import { cn } from "@/lib/utils";
import { TileNav } from "./tile-nav";
import { UserMenu } from "./user-menu";
import type { NavBadges, Role } from "./nav-config";
import { statusLine, type CompanyCard } from "./company-status";

/** Cookie the dashboard layout reads, so the menu loads at the chosen width. */
export const SIDEBAR_COOKIE = "aibos_sidebar";

export function Sidebar({
  role,
  userName,
  email,
  companyName,
  isPlatformAdmin = false,
  hiddenHrefs,
  lockedHrefs,
  badges,
  company,
  initialCollapsed = false,
}: {
  role: Role;
  userName: string;
  email: string;
  companyName: string;
  isPlatformAdmin?: boolean;
  hiddenHrefs?: string[];
  lockedHrefs?: string[];
  badges?: NavBadges;
  /** The company's plan and trial: the trial countdown shows in the user menu. */
  company: CompanyCard;
  /** From the cookie: the menu was shrunk to icons last time. */
  initialCollapsed?: boolean;
}) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? "collapsed" : "open"}; path=/; max-age=31536000; samesite=lax`;
  };
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside
      className={cn(
        // Sticky at screen height: the page scrolls, the menu and its
        // shrink button stay in view.
        "sticky top-0 z-30 hidden h-screen shrink-0 flex-col self-start border-r border-white/[0.09] transition-[width] duration-200 ease-out sm:flex light:border-white/80 glass-panel",
        collapsed ? "w-[4.5rem]" : "w-[6.75rem]"
      )}
    >
      <div className="flex h-16 shrink-0 items-center justify-center px-2">
        <Link href="/dashboard" aria-label="AIBOS dashboard" className="flex items-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400">
          {/* The same lockup as the landing page: the mark in its dark badge. */}
          <LogoBadge iconOnly />
        </Link>
      </div>
      <TileNav
        role={role}
        isPlatformAdmin={isPlatformAdmin}
        hiddenHrefs={hiddenHrefs}
        lockedHrefs={lockedHrefs}
        badges={badges}
        compact={collapsed}
      />
      <div className={cn("flex items-center justify-center gap-1 border-t border-white/[0.06] px-2 py-3 light:border-slate-200", collapsed && "flex-col")}>
        <div>
          <UserMenu userName={userName} email={email} role={role} companyName={companyName} status={statusLine(company.subscription)} compact />
        </div>
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "Show the names" : "Hide the names"}
          title={collapsed ? "Show the names" : "Hide the names"}
          // Shrunk, the button stacks above the avatar so it stays easy to find.
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:text-slate-500 light:hover:bg-slate-900/5 light:hover:text-slate-900",
            collapsed && "order-first"
          )}
        >
          <ToggleIcon className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
