"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { AlarmClock, BellRing, Trash2 } from "@/components/ui/icons";
import { changeAlarms, chime, useAlarms } from "@/components/layout/alarm-store";
import { ALARM_HOURS, nextAt, parseTime, sortAlarms, type Alarm } from "@/lib/alarms";
import type { WeekDay } from "@/lib/agenda-week";
import { APP_TIME_ZONE, cn } from "@/lib/utils";

/** Calls back at the start of every second, and when a sleeping tab wakes. */
function eachSecond(tick: () => void) {
  let timer = 0;
  const plan = () => {
    timer = window.setTimeout(() => {
      tick();
      plan();
    }, 1_010 - (Date.now() % 1_000));
  };
  plan();
  document.addEventListener("visibilitychange", tick);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", tick);
  };
}
const second = () => Math.floor(Date.now() / 1_000);
const hhmm = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE });
const dayOf = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: APP_TIME_ZONE });

function inWords(ms: number) {
  const m = Math.ceil(ms / 60_000);
  if (m < 60) return `in ${m} min`;
  return m % 60 ? `in ${Math.floor(m / 60)} h ${m % 60} min` : `in ${m / 60} h`;
}

/** Things shown under Coming days. */
const DAYS_SHOWN = 3;

const muted = "text-slate-400 light:text-slate-600";
const bright = "text-slate-50 light:text-slate-900";
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400";
const head = "text-xs font-semibold uppercase tracking-wide text-slate-400 light:text-slate-500";
const line = "border-t border-white/[0.08] light:border-slate-200";
const box = "h-10 min-w-0 rounded-lg border border-white/15 bg-white/[0.05] text-sm text-slate-50 placeholder:text-slate-400 focus-visible:border-cyan-400 light:border-slate-300 light:bg-white light:text-slate-900 light:placeholder:text-slate-500";

/** The time in South Africa, and an alarm clock: events and reminders ring by
 * themselves, a click shows what is coming and takes a new reminder. */
export function TopClock({ now, agenda, who }: { now: number; agenda: boolean; who: string }) {
  // The server's minute first, so the page and the browser agree.
  const at = useSyncExternalStore(eachSecond, second, () => now * 60) * 1_000;
  const [open, setOpen] = useState(false);
  const [week, setWeek] = useState<{ days: WeekDay[]; more: number } | "failed" | null>(null);
  const [shared, setShared] = useState<Alarm[]>([]);
  const store = useAlarms(who);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  const { ringing, next } = sortAlarms(shared, store.own, store.done.map((d) => d.id), at);
  const rings = agenda ? ringing : [];
  const time = hhmm(at);
  const date = new Date(at).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: APP_TIME_ZONE });

  useEffect(() => {
    if (!agenda) return;
    let off = false;
    const load = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/agenda?alarms=1");
        if (r.ok && !off) setShared((await r.json()).alarms);
      } catch {
        // Offline: what was loaded still rings.
      }
    };
    void load();
    const timer = window.setInterval(load, 5 * 60_000);
    document.addEventListener("visibilitychange", load);
    return () => {
      off = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [agenda, open]);

  // Rings three times, then only shows.
  const ringKey = rings.map((r) => r.id).join();
  useEffect(() => {
    if (!ringKey || !store.sound) return;
    chime();
    let left = 2;
    const timer = window.setInterval(() => {
      chime();
      if (--left === 0) window.clearInterval(timer);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [ringKey, store.sound]);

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

  const stop = (a: Alarm, again = false) =>
    changeAlarms(who, (s) => {
      const id = `own-${Date.now()}`;
      return {
        ...s,
        done: [...s.done, { id: a.id, on: Date.now() }],
        own: [...s.own.filter((o) => o.id !== a.id), ...(again ? [{ ...a, id, at: Date.now() + 10 * 60_000 }] : [])],
      };
    });

  const seconds = String(Math.floor(at / 1_000) % 60).padStart(2, "0");
  const face = (
    <>
      <AlarmClock className={cn("h-5 w-5", rings.length ? "text-amber-400 light:text-amber-600" : "text-cyan-300 light:text-cyan-700")} />
      <time dateTime={new Date(at).toISOString()} className="flex items-baseline gap-1 whitespace-nowrap leading-none">
        <span className={cn("font-display text-base font-bold tabular-nums tracking-tight", bright)}>{time}</span>
        <span className={cn("text-xs tabular-nums", muted)}>{seconds}</span>
      </time>
    </>
  );
  const pill = "hidden h-10 items-center gap-2.5 rounded-full border px-3.5 lg:inline-flex";
  if (!agenda) return <span className={cn(pill, "border-white/10 light:border-slate-200")}>{face}</span>;

  const status = rings.length ? rings[0].title : next.length ? `${hhmm(next[0].at)} ${next[0].title}` : "No alarms";
  const days = week && week !== "failed" ? week.days.filter((d) => d.items.length > 0) : [];
  // The first few only, so the card stays short; the calendar has the rest.
  const shown = days.map((d, i) => ({ ...d, items: d.items.slice(0, Math.max(0, DAYS_SHOWN - days.slice(0, i).reduce((n, x) => n + x.items.length, 0))) })).filter((d) => d.items.length > 0);
  const count = days.reduce((n, d) => n + d.items.length, 0) + (week && week !== "failed" ? week.more : 0);

  return (
    <>
      <div ref={root} className="relative hidden shrink-0 lg:block">
        <button
          ref={button}
          type="button"
          onClick={show}
          aria-expanded={open}
          aria-label={`${time}. ${rings.length ? `Alarm: ${status}` : next.length ? `Next alarm ${status}` : status}. Open the alarm clock`}
          className={cn(
            pill,
            "bg-white/[0.03] transition-colors hover:bg-white/[0.07] light:bg-white light:hover:bg-slate-50",
            focus,
            rings.length ? "border-amber-400/70 alert-beat" : open ? "border-cyan-400 shadow-[0_0_0_1px_rgb(34_211_238)]" : "border-white/15 light:border-slate-300"
          )}
        >
          {face}
          <span className={cn("hidden max-w-40 items-center gap-2 border-l border-white/10 pl-2.5 text-sm xl:flex light:border-slate-200", muted)}>
            <span className={cn("h-2 w-2 shrink-0 rounded-full", rings.length ? "bg-amber-400" : next.length ? "bg-cyan-400" : "bg-emerald-400 light:bg-emerald-600")} />
            <span className="truncate">{status}</span>
          </span>
        </button>

        {open && (
          <div role="dialog" aria-label="Alarm clock" className="absolute left-0 top-full z-50 mt-2.5 max-h-[calc(100dvh-5.5rem)] w-[22rem] overflow-y-auto rounded-2xl border border-[var(--pop-line)] p-4 shadow-2xl glass-strong">
            <p className="flex items-baseline gap-1.5 leading-none">
              <span className={cn("font-display text-4xl font-bold tabular-nums tracking-tight", bright)}>{time}</span>
              <span className={cn("text-lg tabular-nums", muted)}>{seconds}</span>
            </p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className={cn("text-sm", muted)}>{date}</p>
              <span className={cn("rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-xs font-semibold light:border-slate-200 light:bg-slate-100", bright)}>
                {week === null ? "This week" : week === "failed" ? "Offline" : count === 0 ? "Quiet week" : `${count} this week`}
              </span>
            </div>

            {next.length > 0 || rings.length > 0 ? (
              <Card icon={rings.length ? BellRing : AlarmClock} on={rings.length > 0} title={rings.length ? rings[0].title : `${next[0].title}`} text={rings.length ? `Since ${hhmm(rings[0].at)}` : `${hhmm(next[0].at)}, ${inWords(next[0].at - at)}`} />
            ) : (
              <Card icon={AlarmClock} title={`No alarms in the next ${ALARM_HOURS} hours`} text="Events and customer reminders appear here by themselves" />
            )}

            <h3 className={cn(head, "mt-4")}>Next {ALARM_HOURS} hours</h3>
            {next.length === 0 ? (
              <p className={cn("mt-2 text-sm", muted)}>Nothing scheduled.</p>
            ) : (
              <ul className="mt-1">
                {next.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-1.5">
                    <span className="w-11 shrink-0 text-sm font-semibold tabular-nums text-cyan-300 light:text-cyan-800">{hhmm(a.at)}</span>
                    <span className="min-w-0 flex-1">
                      {a.href ? (
                        <Link href={a.href} onClick={() => setOpen(false)} className={cn("block truncate rounded text-sm font-medium hover:underline", bright, focus)}>
                          {a.title}
                        </Link>
                      ) : (
                        <span className={cn("block truncate text-sm font-medium", bright)}>{a.title}</span>
                      )}
                      <span className={cn("block truncate text-xs", muted)}>{[dayOf(a.at) !== dayOf(at) && "Tomorrow", a.detail].filter(Boolean).join(" · ")}</span>
                    </span>
                    {a.own && (
                      <button type="button" onClick={() => stop(a)} aria-label={`Remove ${a.title}`} className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-white/[0.07] light:hover:bg-slate-100", muted, focus)}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <AddReminder at={at} onAdd={(title, when) => changeAlarms(who, (s) => ({ ...s, own: [...s.own, { id: `own-${Date.now()}`, title, detail: "Only for you, on this device", at: when }] }))} />

            <h3 className={cn(head, line, "mt-4 pt-4")}>Coming days</h3>
            {week === null ? (
              <p role="status" className={cn("mt-2 text-sm", muted)}>
                Looking at your week...
              </p>
            ) : week === "failed" ? (
              <p role="alert" className={cn("mt-2 text-sm", muted)}>
                Your week could not be loaded. Close this and try again.
              </p>
            ) : days.length === 0 ? (
              <p className={cn("mt-2 text-sm", muted)}>Nothing planned.</p>
            ) : (
              <div className="-mx-2 mt-1">
                {shown.map((d) => (
                  <section key={d.label} className="pt-1.5">
                    <h4 className="px-2 text-xs font-semibold text-cyan-300 light:text-cyan-800">{d.label}</h4>
                    <ul>
                      {d.items.map((i) => (
                        <li key={i.id}>
                          <Link href={i.href} onClick={() => setOpen(false)} className={cn("block rounded-lg px-2 py-1.5 transition-colors hover:bg-white/[0.06] light:hover:bg-slate-900/5", focus)}>
                            <span className={cn("block truncate text-sm font-medium", bright)}>{i.title}</span>
                            <span className={cn("block truncate text-xs", muted)}>{i.detail}</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
            <Link href="/dashboard/calendar" onClick={() => setOpen(false)} className={cn("mt-2 inline-block rounded text-sm font-medium text-cyan-300 hover:text-cyan-200 light:text-cyan-800", focus)}>
              {count > DAYS_SHOWN ? `${count - DAYS_SHOWN} more in the calendar` : "Open the calendar"}
            </Link>

            <div className={cn(line, "mt-4 flex items-center justify-between pt-3.5")}>
              <span className={cn("text-sm font-semibold", bright)}>Alarm sound</span>
              <div role="group" aria-label="Alarm sound" className="flex rounded-lg border border-white/10 bg-white/[0.03] p-0.5 light:border-slate-200 light:bg-slate-100">
                {[true, false].map((on) => (
                  <button
                    key={String(on)}
                    type="button"
                    aria-pressed={store.sound === on}
                    onClick={() => {
                      changeAlarms(who, (s) => ({ ...s, sound: on }));
                      if (on) chime();
                    }}
                    className={cn("rounded-md px-3.5 py-1.5 text-sm font-semibold transition-colors", focus, store.sound === on ? "bg-white/15 text-white light:bg-white light:text-slate-900 light:shadow-sm" : cn(muted, "hover:text-slate-200 light:hover:text-slate-900"))}
                  >
                    {on ? "On" : "Off"}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Ringing: on every screen size, over whatever is open. */}
      {rings.length > 0 && (
        <div role="alert" className="fixed inset-x-3 top-20 z-[60] mx-auto max-w-sm rounded-2xl border border-amber-400/60 p-4 shadow-2xl glass-strong">
          <div className="flex items-start gap-3">
            <BellRing className="mt-0.5 h-6 w-6 text-amber-400 light:text-amber-600" />
            <div className="min-w-0 flex-1">
              <p className={cn("break-words text-base font-semibold", bright)}>{rings[0].title}</p>
              <p className={cn("text-sm", muted)}>
                {hhmm(rings[0].at)}
                {rings.length > 1 && `, and ${rings.length - 1} more`}
              </p>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => stop(rings[0])} className={cn("h-10 flex-1 rounded-lg bg-cyan-400 text-sm font-semibold text-[#0a1428] hover:bg-cyan-300", focus)}>
              Done
            </button>
            <button type="button" onClick={() => stop(rings[0], true)} className={cn("h-10 flex-1 rounded-lg border border-white/15 text-sm font-semibold hover:bg-white/[0.07] light:border-slate-300 light:hover:bg-slate-100", bright, focus)}>
              Again in 10 min
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Card({ icon: Icon, title, text, on = false }: { icon: typeof AlarmClock; title: string; text: string; on?: boolean }) {
  return (
    <div className={cn("mt-4 flex items-center gap-3.5 rounded-xl border p-3.5", on ? "border-amber-400/50 bg-amber-400/10" : "border-white/10 bg-white/[0.04] light:border-slate-200 light:bg-slate-50")}>
      <Icon className={cn("h-6 w-6", on ? "text-amber-400 light:text-amber-600" : "text-cyan-300 light:text-cyan-700")} />
      <div className="min-w-0">
        <p className={cn("truncate text-sm font-semibold", bright)}>{title}</p>
        <p className={cn("mt-0.5 text-[13px] leading-snug", muted)}>{text}</p>
      </div>
    </div>
  );
}

function AddReminder({ at, onAdd }: { at: number; onAdd: (title: string, when: number) => void }) {
  // An hour from when it was opened, to start with.
  const [time, setTime] = useState(() => hhmm(at + 3_600_000));
  const [title, setTitle] = useState("");
  const [bad, setBad] = useState(false);
  const minutes = parseTime(time);

  function add(e: FormEvent) {
    e.preventDefault();
    if (minutes === null) return setBad(true);
    if (!title.trim()) return;
    onAdd(title.trim(), nextAt(minutes, Date.now()));
    setTitle("");
    setBad(false);
  }

  return (
    <form onSubmit={add} noValidate className={cn(line, "mt-4 pt-4")}>
      <h3 className={head}>Add a reminder</h3>
      <div className="mt-2 flex gap-2">
        <input
          aria-label="Time"
          inputMode="numeric"
          maxLength={5}
          value={time}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            setTime(e.target.value);
            setBad(false);
          }}
          onBlur={() => minutes !== null && setTime(`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`)}
          aria-invalid={bad}
          className={cn(box, focus, "w-[4.5rem] shrink-0 text-center font-semibold tabular-nums", bad && "border-red-400 light:border-red-500")}
        />
        <input aria-label="What to remember" placeholder="e.g. Call the supplier" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} className={cn(box, focus, "flex-1 px-3")} />
        <button type="submit" className={cn("h-10 rounded-lg bg-cyan-400 px-4 text-sm font-semibold text-[#0a1428] hover:bg-cyan-300", focus)}>
          Add
        </button>
      </div>
      {bad && (
        <p role="alert" className="mt-1.5 text-xs text-red-300 light:text-red-700">
          Write the time like 14:30.
        </p>
      )}
    </form>
  );
}
