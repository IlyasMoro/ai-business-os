"use client";

import { addDays, addMonths, addYears, format, startOfMonth } from "date-fns";
import { useEffect, useId, useRef, useState, type ComponentPropsWithRef, type KeyboardEvent } from "react";
import { CalendarClock, ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { dayKey, monthWeeks, todayInSouthAfrica } from "@/lib/month-grid";
import { cn } from "@/lib/utils";
import { typeInto, usePopPlacement } from "./pop";

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

const parseDay = (value: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return m && Number(m[1]) > 1000 ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

const step =
  "flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:text-slate-600 light:hover:bg-slate-100 light:hover:text-slate-900";

/**
 * A date (or date and time) that can be typed like any date field, with a
 * calendar in the system's own colours instead of the browser's grey one.
 * The field stays a real date input, so forms, limits and typing work as
 * always. Phones and tablets keep their own picker, made for fingers.
 */
export function DateField({ type, inputClassName, ...props }: Omit<ComponentPropsWithRef<"input">, "className"> & { type: "date" | "datetime-local"; inputClassName: string }) {
  const id = useId();
  const wrap = useRef<HTMLSpanElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [today, setToday] = useState<Date | null>(null);
  // The day the arrow keys are on; its month is the one shown.
  const [cursor, setCursor] = useState(() => new Date(2026, 0, 1));
  const [value, setValue] = useState("");
  const [limits, setLimits] = useState({ min: "", max: "" });
  const [months, setMonths] = useState(false);
  const withTime = type === "datetime-local";

  usePopPlacement(open, wrap, panel, `${dayKey(cursor).slice(0, 7)}${months}`);
  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true });
  }, [open, cursor, months]);

  const field = () => wrap.current!.querySelector("input")!;

  function start() {
    const input = field();
    const now = todayInSouthAfrica();
    setToday(now);
    setValue(input.value);
    setLimits({ min: input.min.slice(0, 10), max: input.max.slice(0, 10) });
    setCursor(parseDay(input.value) ?? (input.min && input.min > dayKey(now) ? parseDay(input.min)! : now));
    setMonths(false);
  }
  const close = () => {
    panel.current?.hidePopover();
    field().focus({ preventScroll: true });
  };
  const allowed = (d: Date) => (!limits.min || dayKey(d) >= limits.min) && (!limits.max || dayKey(d) <= limits.max);
  const time = value.slice(11, 16) || "09:00";

  function write(next: string) {
    setValue(next);
    typeInto(field(), next);
  }
  function choose(d: Date) {
    if (!allowed(d)) return;
    setCursor(d);
    write(withTime ? `${dayKey(d)}T${time}` : dayKey(d));
    if (!withTime) close();
  }
  function setTime(next: string) {
    write(`${value.slice(0, 10) || dayKey(cursor)}T${next}`);
  }

  function onGridKey(e: KeyboardEvent) {
    const move: Record<string, () => Date> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      PageUp: () => addMonths(cursor, -1),
      PageDown: () => addMonths(cursor, 1),
    };
    if (!move[e.key]) return;
    e.preventDefault();
    setCursor(move[e.key]());
  }

  const blocked = props.disabled || props.readOnly;

  return (
    <span ref={wrap} className="date-field relative inline-block w-full align-top has-[.w-auto]:w-auto">
      <input
        type={type}
        {...props}
        className={inputClassName}
        onClick={(e) => {
          props.onClick?.(e);
          // Firefox opens its own calendar on any click in the field.
          if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) e.preventDefault();
        }}
        onKeyDown={(e) => {
          props.onKeyDown?.(e);
          // The keys that open the browser's calendar open this one.
          if (blocked || !(e.key === "F4" || e.key === " " || (e.altKey && e.key === "ArrowDown"))) return;
          e.preventDefault();
          panel.current?.showPopover();
        }}
      />
      <button
        type="button"
        popoverTarget={id}
        disabled={blocked}
        aria-label="Open calendar"
        className="date-open absolute right-1 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 transition-colors hover:text-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 disabled:opacity-50 light:text-slate-500 light:hover:text-cyan-700"
      >
        <CalendarClock className="h-4 w-4" />
      </button>

      <div
        ref={panel}
        id={id}
        popover="auto"
        role="dialog"
        aria-label="Choose a date"
        className="pop-panel w-[18rem] p-3 text-sm"
        onBeforeToggle={(e) => {
          if (e.newState === "open") start();
        }}
        onToggle={(e) => setOpen(e.newState === "open")}
      >
        {today && (
          <>
            <div className="flex items-center justify-between">
              <button type="button" aria-label={months ? "Previous year" : "Previous month"} className={step} onClick={() => setCursor(months ? addYears(cursor, -1) : addMonths(cursor, -1))}>
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={months ? "Show days" : "Choose month and year"}
                onClick={() => setMonths(!months)}
                className="rounded-lg px-3 py-1.5 font-semibold text-slate-100 transition-colors hover:bg-white/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:text-slate-900 light:hover:bg-slate-100"
              >
                {format(cursor, months ? "yyyy" : "MMMM yyyy")}
              </button>
              <button type="button" aria-label={months ? "Next year" : "Next month"} className={step} onClick={() => setCursor(months ? addYears(cursor, 1) : addMonths(cursor, 1))}>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {months ? (
              <div className="mt-2 grid grid-cols-3 gap-1">
                {Array.from({ length: 12 }, (_, m) => (
                  <button
                    key={m}
                    type="button"
                    data-on={m === cursor.getMonth() || undefined}
                    className="pop-item h-10"
                    onClick={() => {
                      setCursor(startOfMonth(new Date(cursor.getFullYear(), m, 1)));
                      setMonths(false);
                    }}
                  >
                    {format(new Date(2026, m, 1), "MMM")}
                  </button>
                ))}
              </div>
            ) : (
              <div onKeyDown={onGridKey} className="mt-2 grid grid-cols-7 gap-0.5 text-center">
                {WEEKDAYS.map((d) => (
                  <span key={d} className="py-1 text-xs text-slate-500">
                    {d}
                  </span>
                ))}
                {monthWeeks(cursor)
                  .flat()
                  .map((d) => {
                    const key = dayKey(d);
                    return (
                      <button
                        key={key}
                        type="button"
                        tabIndex={key === dayKey(cursor) ? 0 : -1}
                        disabled={!allowed(d)}
                        aria-label={format(d, "d MMMM yyyy")}
                        aria-pressed={value.slice(0, 10) === key}
                        aria-current={key === dayKey(today) ? "date" : undefined}
                        data-on={value.slice(0, 10) === key || undefined}
                        onClick={() => choose(d)}
                        className={cn("pop-item h-9 tabular-nums", d.getMonth() !== cursor.getMonth() && "opacity-40", key === dayKey(today) && "font-semibold text-cyan-300 light:text-cyan-700")}
                      >
                        {d.getDate()}
                      </button>
                    );
                  })}
              </div>
            )}

            {withTime && !months && (
              <div className="mt-3 flex items-center gap-2 border-t border-white/[0.08] pt-3 light:border-slate-200">
                <span className="mr-auto text-slate-400 light:text-slate-500">Time</span>
                <select aria-label="Hour" value={time.slice(0, 2)} onChange={(e) => setTime(`${e.target.value}:${time.slice(3)}`)} className="pop-select">
                  {HOURS.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
                <select aria-label="Minutes" value={time.slice(3)} onChange={(e) => setTime(`${time.slice(0, 2)}:${e.target.value}`)} className="pop-select">
                  {[...new Set([...MINUTES, time.slice(3)])].sort().map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </div>
            )}

            <div className="mt-2 flex items-center justify-between border-t border-white/[0.08] pt-2 light:border-slate-200">
              {props.required ? (
                <span />
              ) : (
                <button
                  type="button"
                  className="pop-link"
                  onClick={() => {
                    write("");
                    close();
                  }}
                >
                  Clear
                </button>
              )}
              {withTime ? (
                <button
                  type="button"
                  className="pop-link"
                  onClick={() => {
                    if (!value) write(`${dayKey(cursor)}T${time}`);
                    close();
                  }}
                >
                  Done
                </button>
              ) : (
                <button type="button" className="pop-link" disabled={!allowed(today)} onClick={() => choose(today)}>
                  Today
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </span>
  );
}
