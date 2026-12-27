import Link from "next/link";
import { ArrowRight, Check, type Icon } from "@/components/ui/icons";
import { APP_TIME_ZONE, cn, formatCurrency } from "@/lib/utils";

/* The right side of the card at the top of the dashboard: one useful thing
   for whoever is looking, never an empty space. */

const caption = "text-sm text-slate-300 light:text-slate-600";
const row = "group -mx-2 flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-white/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:hover:bg-slate-900/5";
const DAY = 24 * 60 * 60 * 1000;

export type DayTotal = { start: Date; total: number };

/** The last seven days up to today, oldest first. South Africa has no
 * daylight saving, so a day is always 24 hours. */
export function lastSevenDays(todayStart: Date, received: { date: Date; amount: number }[]): DayTotal[] {
  return Array.from({ length: 7 }, (_, i) => {
    const start = new Date(todayStart.getTime() - (6 - i) * DAY);
    const end = start.getTime() + DAY;
    const total = received.reduce((sum, t) => (t.date >= start && t.date.getTime() < end ? sum + t.amount : sum), 0);
    return { start, total };
  });
}

const weekday = (d: Date, style: "short" | "long") => d.toLocaleDateString("en-ZA", { weekday: style, timeZone: APP_TIME_ZONE });

/** Money received in the last seven days, a bar for each. */
export function WeekReceived({ days, ordersToday }: { days: DayTotal[]; ordersToday: number | null }) {
  const total = days.reduce((sum, d) => sum + d.total, 0);
  const most = Math.max(...days.map((d) => d.total), 1);
  const today = days[days.length - 1].total;
  return (
    <div className="flex items-end justify-between gap-3 sm:gap-5">
      <div className="min-w-0">
        <p className={cn(caption, "whitespace-nowrap")}>Received, last 7 days</p>
        <p className="mt-0.5 whitespace-nowrap text-2xl font-semibold tabular-nums text-white light:text-slate-900">{formatCurrency(total, { cents: false })}</p>
        <p className="mt-1 whitespace-nowrap text-xs text-slate-400 light:text-slate-500">
          {formatCurrency(today, { cents: false })} today
          {ordersToday !== null && ` · ${ordersToday} new ${ordersToday === 1 ? "order" : "orders"}`}
        </p>
      </div>
      <ol className="flex shrink-0 gap-1">
        {days.map((day, i) => (
          <li key={day.start.toISOString()} className="group/day relative flex w-4 flex-col sm:w-6 items-center gap-1">
            <span className="flex h-14 w-full items-end justify-center">
              <span
                aria-hidden
                className={cn("w-2.5 rounded-t sm:w-3.5 bg-emerald-500 transition-opacity group-hover/day:opacity-100", i < 6 && "opacity-65")}
                style={{ height: day.total > 0 ? `${Math.max(6, (day.total / most) * 100)}%` : "2px" }}
              />
            </span>
            <span className={cn("text-[11px] leading-none", i === 6 ? "font-semibold text-white light:text-slate-900" : "text-slate-400 light:text-slate-500")} aria-hidden>
              {weekday(day.start, "short").slice(0, 2)}
            </span>
            <span className="sr-only">
              {weekday(day.start, "long")}: {formatCurrency(day.total)}
            </span>
            <span aria-hidden className="pointer-events-none absolute bottom-full right-0 z-10 mb-1 hidden whitespace-nowrap rounded-md border border-white/10 bg-(--pop) px-2 py-1 text-xs text-slate-100 shadow-lg group-hover/day:block light:border-slate-200 light:text-slate-900">
              {weekday(day.start, "long")}: {formatCurrency(day.total)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export type SetupStep = { label: string; href: string; done: boolean };

/** A new company: the first things to enter, ticked off as they are done. */
export function SetupSteps({ steps }: { steps: SetupStep[] }) {
  return (
    <div>
      <p className={caption}>
        Set up your company, {steps.filter((s) => s.done).length} of {steps.length} done
      </p>
      <ol className="mt-1.5">
        {/* The next three; the page has them all. */}
        {steps.map((step, i) => ({ step, i })).filter(({ step }) => !step.done).slice(0, 3).map(({ step, i }) => (
          <li key={step.href}>
            <Link href={step.href} className={row}>
              <span
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-semibold",
                  step.done ? "border-emerald-500 bg-emerald-500 text-white" : "border-white/25 text-slate-300 light:border-slate-300 light:text-slate-600",
                )}
              >
                {step.done ? <Check aria-label="Done" strokeWidth={3} className="h-3 w-3" /> : i + 1}
              </span>
              <span className={cn("flex-1", step.done ? "text-slate-400 light:text-slate-500" : "text-slate-100 light:text-slate-800")}>{step.label}</span>
              {!step.done && <ArrowRight aria-hidden className="h-3.5 w-3.5 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-cyan-300" />}
            </Link>
          </li>
        ))}
      </ol>
      <Link href="/dashboard/start" className="mt-1.5 inline-block text-sm font-medium text-cyan-300 hover:text-cyan-200 light:text-cyan-800">
        All steps
      </Link>
    </div>
  );
}

/** An employee: straight to the things they enter most. */
export function QuickActions({ actions }: { actions: { label: string; href: string; icon: Icon }[] }) {
  return (
    <div>
      <p className={caption}>Start something new</p>
      <ul className="mt-2.5 grid grid-cols-2 gap-2">
        {actions.map((a) => (
          <li key={a.href}>
            <Link
              href={a.href}
              className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:border-slate-200 light:bg-white/70 light:text-slate-800 light:hover:border-slate-300 light:hover:bg-white"
            >
              <a.icon aria-hidden className="h-4 w-4 shrink-0 text-cyan-300 light:text-cyan-700" />
              {a.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
