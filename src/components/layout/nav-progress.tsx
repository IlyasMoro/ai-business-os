"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/** Sent by code that opens a page without a link (the menu, the search). */
export const NAV_START_EVENT = "aibos:nav-start";

const internal = (e: Event) => {
  const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
  // data-stays: a link that opens something over the page instead.
  if (!a || a.dataset.stays || a.target === "_blank" || a.hasAttribute("download") || a.origin !== location.origin || !a.pathname.startsWith("/dashboard")) return null;
  return a.pathname === location.pathname && a.search === location.search ? null : a;
};

/**
 * Moving between pages without a flash: the page you are on stays until the
 * next one is ready (there is no grey placeholder), and a thin line at the
 * top shows it is on its way. Resting on a link loads its page ahead, so
 * most clicks open at once.
 */
export function NavProgress() {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const router = useRouter();
  const here = `${pathname}?${query}`;
  const [from, setFrom] = useState<string | null>(null);
  // Arrived anywhere, by Back as well: the wait is over.
  const [shown, setShown] = useState(here);
  if (shown !== here) {
    setShown(here);
    setFrom(null);
  }
  const busy = from === here;
  const at = useRef(here);
  useEffect(() => {
    at.current = here;
  }, [here]);

  useEffect(() => {
    const start = () => setFrom(at.current);
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (internal(e)) start();
    };
    let rest: number | undefined;
    const warmed = new Map<string, number>();
    const onOver = (e: MouseEvent) => {
      window.clearTimeout(rest);
      const a = internal(e);
      if (!a) return;
      const href = a.pathname + a.search;
      rest = window.setTimeout(() => {
        // Loaded pages are used for up to 30 seconds (next.config.ts).
        if (Date.now() - (warmed.get(href) ?? 0) < 25_000) return;
        warmed.set(href, Date.now());
        router.prefetch(href, { kind: "full" } as unknown as Parameters<typeof router.prefetch>[1]);
      }, 70);
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("mouseover", onOver, { passive: true });
    window.addEventListener(NAV_START_EVENT, start);
    return () => {
      window.clearTimeout(rest);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("mouseover", onOver);
      window.removeEventListener(NAV_START_EVENT, start);
    };
  }, [router]);

  // Never left running, for example when a page asks before leaving.
  useEffect(() => {
    if (!busy) return;
    const id = window.setTimeout(() => setFrom(null), 12_000);
    return () => window.clearTimeout(id);
  }, [busy]);

  return busy ? <div role="progressbar" aria-label="Opening the page" className="nav-progress" /> : null;
}
