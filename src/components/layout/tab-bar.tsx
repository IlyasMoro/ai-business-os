"use client";

import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type Tab = { href: string; label: string; icon?: React.ComponentType<{ className?: string }> };

/**
 * The tabs of a section (Settings, CRM, Controlling). A layout keeps them
 * mounted, so they stay still while the page below changes; the underline
 * slides to a tab the moment it is clicked, before its page arrives.
 */
export function TabBar({ label, tabs, at, className }: { label: string; tabs: readonly Tab[]; at?: string; className?: string }) {
  const pathname = usePathname();
  // `at` is the tab to light up on a page below it.
  // The tab clicked, until any page arrives.
  const [clicked, setClicked] = useState<string | null>(null);
  const [shown, setShown] = useState(pathname);
  if (shown !== pathname) {
    setShown(pathname);
    setClicked(null);
  }
  const current = clicked ?? at ?? pathname;
  const list = useRef<HTMLUListElement>(null);
  const bar = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const place = () => {
      const li = list.current?.querySelector<HTMLElement>("[data-on=true]");
      if (!li || !bar.current) return;
      bar.current.style.width = `${li.offsetWidth}px`;
      bar.current.style.transform = `translateX(${li.offsetLeft}px)`;
      li.scrollIntoView({ block: "nearest", inline: "nearest" });
    };
    place();
    const ro = new ResizeObserver(place);
    if (list.current) ro.observe(list.current);
    return () => ro.disconnect();
  }, [current]);

  return (
    <nav aria-label={label} className={cn("-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0", className)}>
      <ul ref={list} className="relative flex min-w-max gap-1 border-b border-white/[0.08] light:border-slate-200">
        {tabs.map((tab) => {
          const on = tab.href === current;
          return (
            <li key={tab.href} data-on={on}>
              <Link
                href={tab.href}
                aria-current={on ? "page" : undefined}
                onClick={(e) => {
                  if (!e.metaKey && !e.ctrlKey && !e.shiftKey && tab.href !== pathname) setClicked(tab.href);
                }}
                className={cn(
                  "flex items-center gap-2 whitespace-nowrap px-3 py-2.5 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-cyan-400",
                  on ? "text-white light:text-slate-900" : "text-slate-400 hover:text-slate-100 light:text-slate-500 light:hover:text-slate-900"
                )}
              >
                {tab.icon && <tab.icon className={cn("h-4 w-4", on && "text-blue-400 light:text-blue-600")} />}
                {tab.label}
              </Link>
            </li>
          );
        })}
        <span
          ref={bar}
          aria-hidden
          className="absolute -bottom-px left-0 h-0.5 rounded-full bg-cyan-400 transition-[transform,width] duration-200 ease-out motion-reduce:transition-none light:bg-cyan-600"
        />
      </ul>
    </nav>
  );
}
