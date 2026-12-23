"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type MouseEvent } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CopilotMark } from "@/components/brand/copilot-mark";
import { NAV_START_EVENT } from "@/components/layout/nav-progress";
import { cn } from "@/lib/utils";
import { FavouritesIcon, HomeIcon, SettingsIcon } from "./menu-icons";
import { visibleNav, type NavBadge, type NavBadges, type NavGroup, type NavIcon, type NavItem, type Role } from "./nav-config";
import { Flyout, isActive } from "./nav-links";
import { useFavourites } from "./nav-prefs";

const COPILOT = "/dashboard/assistant";
const noSubscribe = () => () => {};

/** Short tile names; the full section name heads the panel. */
const TILE_LABEL: Record<string, string> = { "Customers and Sales": "Sales", "Work Management": "Work" };

type Tile = { key: string; label: string; icon: NavIcon; color: string; href?: string; group?: NavGroup };

/** All the work waiting in a section, in the most urgent tone among it. */
function sumBadges(items: NavItem[], badges: NavBadges): NavBadge | null {
  const found = items.map((i) => badges[i.href]).filter(Boolean);
  const count = found.reduce((s, b) => s + b.count, 0);
  if (!count) return null;
  const tone = found.some((b) => b.tone === "red") ? "red" : found.some((b) => b.tone === "amber") ? "amber" : "blue";
  return { count, tone };
}

const DOT: Record<NavBadge["tone"], string> = {
  red: "bg-red-500 text-white",
  amber: "bg-amber-400 text-amber-950",
  blue: "bg-blue-500 text-white",
};

type Point = { x: number; y: number; t: number };

/** Still moving, and on a line that ends in the open panel. */
function aimedAt(el: Element | null | undefined, trail: Point[]): boolean {
  const panel = el?.getBoundingClientRect();
  const b = trail.at(-1);
  // Only this movement, not where the mouse was before it rested.
  const a = b && trail.find((p) => b.t - p.t < 260);
  if (!panel || !a || !b || performance.now() - b.t > 200 || b.x - a.x < 2) return false;
  const y = b.y + ((b.y - a.y) / (b.x - a.x)) * (panel.left - b.x);
  return y > panel.top - 40 && y < panel.bottom + 40;
}

/** The desktop menu: a column of large icon tiles, one per section. Hover or
 * click a tile and its pages open beside it. `compact` hides the names. */
export function TileNav({
  role,
  isPlatformAdmin = false,
  hiddenHrefs = [],
  lockedHrefs = [],
  badges = {},
  compact = false,
}: {
  role: Role;
  isPlatformAdmin?: boolean;
  hiddenHrefs?: string[];
  lockedHrefs?: string[];
  badges?: NavBadges;
  compact?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [favourites, toggleFavourite] = useFavourites();

  // Light up the clicked page at once, until the new page has arrived.
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const [seenPathname, setSeenPathname] = useState(pathname);
  if (pathname !== seenPathname) {
    setSeenPathname(pathname);
    setPendingHref(null);
  }
  const currentPath = pendingHref ?? pathname;

  const { pinned, groups, settings } = visibleNav({ role, isPlatformAdmin, hiddenHrefs });
  const section = (label: string) => groups.find((g) => g.label === label);
  // Connectivity has a single page, so it shares the Work tile.
  const connect = section("Connectivity");
  const merged = groups
    .filter((g) => g.label !== "Connectivity" && g.label !== "Platform")
    .map((g) => (g.label === "Work Management" && connect ? { ...g, items: [...g.items, ...connect.items] } : g));
  if (connect && !section("Work Management")) merged.push(connect);
  const platform = section("Platform");
  const copilot = pinned.find((i) => i.href === COPILOT);
  const everyPage = [...pinned, ...groups.flatMap((g) => g.items), ...settings];
  const favouriteItems = favourites.flatMap((href) => everyPage.find((i) => i.href === href) ?? []);

  const groupTile = (g: NavGroup): Tile => ({ key: g.label, label: TILE_LABEL[g.label] ?? g.label, icon: g.icon, color: g.color, group: g });
  const tiles: Tile[] = [
    groupTile({ label: "Home", icon: HomeIcon, color: "#22d3ee", items: pinned.filter((i) => i.href !== COPILOT) }),
    ...(copilot ? [{ key: "copilot", label: copilot.label, icon: CopilotMark, color: "#38bdf8", href: copilot.href }] : []),
    ...(favouriteItems.length ? [groupTile({ label: "Favourites", icon: FavouritesIcon, color: "#fbbf24", items: favouriteItems })] : []),
    ...merged.map(groupTile),
    ...(platform ? [groupTile(platform)] : []),
    // Kept at the foot of the menu, away from the daily work.
    ...(settings.length ? [groupTile({ label: "Settings", icon: SettingsIcon, color: "#94a3b8", items: settings })] : []),
  ];

  // ---- The panel beside the menu ----
  const [fly, setFly] = useState<{ key: string; top: number; left: number; fresh: boolean } | null>(null);
  // Where the mouse is heading, to tell "going to the panel" from "going to
  // the next tile". Kept outside state: it changes with every movement.
  const trail = useRef<Point[]>([]);
  const headingToPanel = () => aimedAt(navRef.current?.querySelector(".menu-panel"), trail.current);
  const navRef = useRef<HTMLElement>(null);
  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const canHover = useSyncExternalStore(noSubscribe, () => window.matchMedia("(hover: hover) and (pointer: fine)").matches, () => false);

  useEffect(() => {
    if (!fly) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setFly(null);
      navRef.current?.querySelector<HTMLElement>(`[data-tile="${fly.key}"]`)?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setFly(null);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [fly]);
  useEffect(
    () => () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
    },
    [],
  );

  const place = (key: string, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setFly((was) => ({ key, top: r.top, left: r.right + 10, fresh: !was || (was.key === key && was.fresh) }));
  };
  const enter = (tile: Tile, el: HTMLElement) => {
    if (!canHover) return;
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(openTimer.current);
    if (fly?.key === tile.key) return;
    // On the way across to the open panel, the tiles in between don't take
    // over; anyone who stops on one still gets it.
    const show = () => {
      if (fly && headingToPanel()) {
        openTimer.current = window.setTimeout(show, 60);
        return;
      }
      if (tile.group) place(tile.key, el);
      else setFly(null);
    };
    openTimer.current = window.setTimeout(show, fly ? 50 : 90);
  };
  const leave = () => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    // Crossing the gap to the panel slowly must not lose it.
    const close = () => {
      if (headingToPanel()) closeTimer.current = window.setTimeout(close, 120);
      else setFly(null);
    };
    closeTimer.current = window.setTimeout(close, 300);
  };
  const stay = () => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
  };
  const pick = (href: string) => (e: MouseEvent) => {
    if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && !isActive(href, pathname)) setPendingHref(href);
    window.clearTimeout(openTimer.current);
    setFly(null);
  };

  return (
    <nav ref={navRef} aria-label="Main menu" onScroll={() => setFly(null)} onMouseMove={(e) => (trail.current = [...trail.current.slice(-9), { x: e.clientX, y: e.clientY, t: e.timeStamp }])} className="menu-rail flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden px-1.5 pb-2 pt-1 antialiased">
      {tiles.map((tile) => {
        const here = tile.group
          ? tile.key !== "Favourites" && tile.group.items.some((i) => isActive(i.href, currentPath))
          : isActive(tile.href!, currentPath);
        const open = fly?.key === tile.key;
        // A favourite is already counted on its own section's tile.
        const badge = tile.key === "Favourites" ? null : tile.group ? sumBadges(tile.group.items, badges) : badges[tile.href!];
        const Icon = tile.icon;
        const style = { "--c": tile.color } as CSSProperties;
        const className = cn(
          "menu-tile group/tile relative flex w-full flex-col items-center justify-center rounded-lg text-center",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-400",
          compact ? "py-3" : "gap-1.5 px-1 py-2.5",
          here && "is-here",
          open && "is-open",
        );
        const body = (
          <>
            <span className="menu-gem">
              <Icon className="h-8 w-8" />
              {badge && (
                <span className={cn("absolute -right-2.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-bold leading-none tabular-nums", DOT[badge.tone])}>
                  {badge.count > 99 ? "99+" : badge.count}
                </span>
              )}
            </span>
            {!compact && <span className="menu-name">{tile.label}</span>}
          </>
        );
        const label = `${tile.label}${badge ? `, ${badge.count} waiting` : ""}`;

        return (
          <div key={tile.key} className={cn("shrink-0", tile.key === "Settings" && "mt-auto")} onMouseEnter={(e) => enter(tile, e.currentTarget)} onMouseLeave={leave}>
            {tile.group ? (
              <button
                type="button"
                data-tile={tile.key}
                style={style}
                className={className}
                aria-label={label}
                aria-expanded={open}
                onClick={(e) => {
                  window.clearTimeout(openTimer.current);
                  // With a mouse, pointing shows the panel, so a click goes
                  // straight to the section's main page. By touch or
                  // keyboard, the first press opens the panel instead.
                  const main = tile.group!.items.find((i) => !lockedHrefs.includes(i.href));
                  if (canHover && e.detail > 0 && main && tile.key !== "Favourites") {
                    // The panel stays, so another page is one move away.
                    if (!open) place(tile.key, e.currentTarget);
                    if (e.metaKey || e.ctrlKey || e.shiftKey) window.open(main.href, "_blank");
                    else {
                      if (!isActive(main.href, pathname)) setPendingHref(main.href);
                      window.dispatchEvent(new Event(NAV_START_EVENT));
                      router.push(main.href);
                    }
                  } else if (open) setFly(null);
                  else place(tile.key, e.currentTarget);
                }}
              >
                {body}
              </button>
            ) : (
              <Link href={tile.href!} style={style} className={className} aria-label={label} aria-current={here ? "page" : undefined} onClick={pick(tile.href!)}>
                {body}
              </Link>
            )}
            {/* Straight after its tile, so Tab goes from the tile into the panel. */}
            {open && fly && tile.group && (
              <Flyout
                group={tile.group}
                top={fly.top}
                left={fly.left}
                currentPath={currentPath}
                lockedHrefs={lockedHrefs}
                badges={badges}
                favourites={favourites}
                onToggleFavourite={toggleFavourite}
                onEnter={stay}
                onLeave={leave}
                onPick={pick}
                fresh={fly.fresh}
              />
            )}
          </div>
        );
      })}
    </nav>
  );
}
