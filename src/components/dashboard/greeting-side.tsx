import Link from "next/link";
import { ArrowRight, type Icon } from "@/components/ui/icons";
import { APP_TIME_ZONE, cn, formatCurrency } from "@/lib/utils";

/* What else is in the card at the top of the dashboard: one useful line or a
   few buttons for whoever is looking. */

const caption = "text-sm text-slate-300 light:text-slate-600";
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

/** Money received in the last seven days on one line, a small bar for each. */
export function WeekReceived({ days, ordersToday }: { days: DayTotal[]; ordersToday: number | null }) {
  const total = days.reduce((sum, d) => sum + d.total, 0);
  const most = Math.max(...days.map((d) => d.total), 1);
  const today = days[days.length - 1].total;
  return (
    <div className="flex items-center justify-between gap-4">
      <p className={cn(caption, "min-w-0")}>
        Received, last 7 days <b className="whitespace-nowrap font-semibold tabular-nums text-white light:text-slate-900">{formatCurrency(total, { cents: false })}</b>
        <span className="whitespace-nowrap text-slate-400 light:text-slate-500">
          {" "}
          · {formatCurrency(today, { cents: false })} today
          {ordersToday !== null && ` · ${ordersToday} new ${ordersToday === 1 ? "order" : "orders"}`}
        </span>
      </p>
      <ol className="flex shrink-0 gap-1">
        {days.map((day, i) => (
          <li key={day.start.toISOString()} title={`${weekday(day.start, "long")}: ${formatCurrency(day.total)}`} className="group/day flex h-6 w-2.5 items-end">
            <span aria-hidden className={cn("w-full rounded-t-[3px] bg-emerald-500 transition-opacity group-hover/day:opacity-100", i < 6 && "opacity-65")} style={{ height: day.total > 0 ? `${Math.max(12, (day.total / most) * 100)}%` : "2px" }} />
            <span className="sr-only">
              {weekday(day.start, "long")}: {formatCurrency(day.total)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

export type SetupStep = { label: string; href: string; done: boolean };

/** A new company: how far it is, and what comes next. The page has the rest. */
export function SetupLine({ steps }: { steps: SetupStep[] }) {
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
      <Link href="/dashboard/start" className={cn(caption, "rounded-sm hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:hover:text-slate-900")}>
        Set up your company, {done} of {steps.length} done
      </Link>
      <span aria-hidden className="hidden h-1 w-24 overflow-hidden rounded-full bg-white/10 sm:block light:bg-slate-200">
        <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${(done / steps.length) * 100}%` }} />
      </span>
      {next && (
        <Link href={next.href} className="group inline-flex sm:ml-auto items-center gap-1.5 rounded-sm font-medium text-cyan-300 hover:text-cyan-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:text-cyan-800">
          Next: {next.label.charAt(0).toLowerCase() + next.label.slice(1)}
          <ArrowRight aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}

/** An employee: straight to the things they enter most. */
export function QuickActions({ actions }: { actions: { label: string; href: string; icon: Icon }[] }) {
  return (
    <ul aria-label="Start something new" className="flex flex-wrap gap-2 xl:shrink-0 xl:justify-end">
      {actions.map((a) => (
        <li key={a.href}>
          <Link
            href={a.href}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-sm font-medium text-slate-100 transition-colors hover:border-white/20 hover:bg-white/[0.08] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:border-slate-200 light:bg-white/70 light:text-slate-800 light:hover:border-slate-300 light:hover:bg-white"
          >
            <a.icon aria-hidden className="h-4 w-4 shrink-0 text-cyan-300 light:text-cyan-700" />
            {a.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
