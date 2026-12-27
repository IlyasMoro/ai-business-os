"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { WeekDay } from "@/lib/agenda-week";
import { APP_TIME_ZONE, cn } from "@/lib/utils";

/** Calls back at the start of every minute, and when a sleeping tab wakes. */
function eachMinute(tick: () => void) {
  let timer = 0;
  const plan = () => {
    timer = window.setTimeout(() => {
      tick();
      plan();
    }, 60_050 - (Date.now() % 60_000));
  };
  plan();
  document.addEventListener("visibilitychange", tick);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", tick);
  };
}
const minute = () => Math.floor(Date.now() / 60_000);

/** The time and date in South Africa. A click shows the coming week. */
export function TopClock({ now, agenda }: { now: number; agenda: boolean }) {
  // The server's minute first, so the page and the browser agree.
  const at = new Date(useSyncExternalStore(eachMinute, minute, () => now) * 60_000);
  const [open, setOpen] = useState(false);
  const [week, setWeek] = useState<{ days: WeekDay[]; more: number } | "failed" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const time = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });
  const say = (o: Intl.DateTimeFormatOptions) => at.toLocaleDateString("en-GB", { ...o, timeZone: APP_TIME_ZONE });
  const date = `${say({ weekday: "short" })} ${say({ day: "numeric" })} ${say({ month: "short" }).slice(0, 3)}`;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function show() {
    if (open) return setOpen(false);
    setOpen(true);
    try {
      const r = await fetch("/api/agenda");
      setWeek(r.ok ? await r.json() : "failed");
    } catch {
      setWeek("failed");
    }
  }

  const face = (
    <>
      <time dateTime={at.toISOString()} className="font-display text-lg font-bold leading-none tracking-tight tabular-nums text-white light:text-slate-900">
        {time}
      </time>
      <span className="whitespace-nowrap text-sm font-medium leading-none text-cyan-300 light:text-cyan-800">{date}</span>
    </>
  );
  const row = "-ml-2 hidden h-9 items-center gap-2.5 rounded-lg px-2 lg:inline-flex";
  if (!agenda) return <span className={row}>{face}</span>;

  return (
    <div ref={root} className="relative hidden shrink-0 lg:block">
      <button ref={button} type="button" onClick={show} aria-expanded={open} aria-label={`${time}, ${date}. Show the coming week`} className={cn(row, "transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:hover:bg-slate-900/5", open && "bg-white/[0.06] light:bg-slate-900/5")}>
        {face}
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 w-[22rem] rounded-xl border border-[var(--pop-line)] p-1.5 shadow-2xl glass-strong">
          <p className="px-3 pt-2 text-sm font-semibold text-slate-50 light:text-slate-900">{say({ weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
          <div className="mt-1 max-h-[24rem] overflow-y-auto">
            {week === null ? (
              <p role="status" className="px-3 py-4 text-sm text-slate-400 light:text-slate-600">
                Looking at your week...
              </p>
            ) : week === "failed" ? (
              <p role="alert" className="px-3 py-4 text-sm text-slate-400 light:text-slate-600">
                Your week could not be loaded. Close this and try again.
              </p>
            ) : (
              week.days.map((d) => (
                <section key={d.label} className="pt-2">
                  <h3 className="px-3 text-xs font-semibold text-cyan-300 light:text-cyan-800">{d.label}</h3>
                  {d.items.length === 0 ? (
                    <p className="px-3 py-1.5 text-sm text-slate-400 light:text-slate-600">Nothing planned.</p>
                  ) : (
                    <ul>
                      {d.items.map((i) => (
                        <li key={i.id}>
                          <Link href={i.href} onClick={() => setOpen(false)} className="block rounded-lg px-3 py-1.5 transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:hover:bg-slate-900/5">
                            <span className="block truncate text-sm font-medium text-slate-50 light:text-slate-900">{i.title}</span>
                            <span className="block truncate text-xs text-slate-400 light:text-slate-600">{i.detail}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))
            )}
          </div>
          <Link href="/dashboard/calendar" onClick={() => setOpen(false)} className="mt-1.5 block rounded-lg border-t border-white/[0.06] px-3 py-2.5 text-sm font-medium text-cyan-300 hover:text-cyan-200 light:border-slate-200 light:text-cyan-800">
            {week && week !== "failed" && week.more > 0 ? `${week.more} more in the calendar` : "Open the calendar"}
          </Link>
        </div>
      )}
    </div>
  );
}
