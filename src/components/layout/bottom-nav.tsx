"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { TOGGLE_COPILOT_EVENT } from "@/components/assistant/copilot-panel";
import { CopilotMark } from "@/components/brand/copilot-mark";
import { cn } from "@/lib/utils";
import { HomeIcon, InvoicingIcon, MoreIcon, OrdersIcon } from "./menu-icons";
import type { NavBadges, NavIcon } from "./nav-config";
import { isActive } from "./nav-links";

/** Tells the phone menu (mobile-nav.tsx) to open. */
export const OPEN_MENU_EVENT = "aibos:open-menu";

const ITEMS: { href: string; label: string; icon: NavIcon; color: string }[] = [
  { href: "/dashboard", label: "Home", icon: HomeIcon, color: "#22d3ee" },
  { href: "/dashboard/sales", label: "Sales", icon: OrdersIcon, color: "#5aa2f5" },
  { href: "/dashboard/assistant", label: "Assistant", icon: CopilotMark, color: "#38bdf8" },
  { href: "/dashboard/invoicing", label: "Invoices", icon: InvoicingIcon, color: "#34c98f" },
];

/** Phones only: the four most used pages along the bottom, and More for the rest. */
export function BottomNav({ hiddenHrefs = [], badges = {}, copilot = false }: { hiddenHrefs?: string[]; badges?: NavBadges; copilot?: boolean }) {
  const pathname = usePathname();
  const tile = "menu-tile flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-lg py-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-400";
  return (
    <nav aria-label="Quick menu" className="bg-[#090f1c] light:bg-white fixed inset-x-0 bottom-0 z-40 flex gap-1 border-t border-white/10 px-2 pt-1.5 sm:hidden light:border-slate-200" style={{ paddingBottom: "max(6px, env(safe-area-inset-bottom))" }}>
      {ITEMS.filter((i) => !hiddenHrefs.includes(i.href)).map(({ href, label, icon: Icon, color }) => {
        const here = isActive(href, pathname);
        const badge = badges[href];
        return (
          <Link key={href} href={href} aria-current={here ? "page" : undefined} className={cn(tile, here && "is-here")} style={{ "--c": color } as React.CSSProperties}
            // The assistant opens over the page instead of leaving it.
            onClick={copilot && href === "/dashboard/assistant" && !here ? (e) => { e.preventDefault(); window.dispatchEvent(new Event(TOGGLE_COPILOT_EVENT)); } : undefined}>
            <span className="menu-gem">
              <Icon className="h-[28px] w-[28px]" />
              {badge && <span aria-label={`${badge.count} waiting`} className="absolute -right-2.5 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold leading-none text-white">{badge.count > 99 ? "99+" : badge.count}</span>}
            </span>
            <span className="menu-name">{label}</span>
          </Link>
        );
      })}
      <button type="button" className={tile} style={{ "--c": "#94a3b8" } as React.CSSProperties} onClick={() => window.dispatchEvent(new Event(OPEN_MENU_EVENT))}>
        <span className="menu-gem"><MoreIcon className="h-[28px] w-[28px]" /></span>
        <span className="menu-name">More</span>
      </button>
    </nav>
  );
}
