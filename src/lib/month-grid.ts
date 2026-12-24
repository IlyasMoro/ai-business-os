import { addDays, addMonths, format, startOfMonth, startOfWeek } from "date-fns";

/** "2026-12-24": which calendar day a date falls on. */
export const dayKey = (d: Date) => format(d, "yyyy-MM-dd");

/** Today in South Africa, whatever the server's time zone, at midnight. */
export function todayInSouthAfrica(now = new Date()): Date {
  const [y, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg" }).format(now).split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** The month in "2026-12", or `today`'s for anything else. */
export function parseMonth(value: string | undefined, today: Date): Date {
  const m = /^(20\d{2})-(0[1-9]|1[0-2])$/.exec(value ?? "");
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, 1) : startOfMonth(today);
}

export const monthKey = (d: Date) => format(d, "yyyy-MM");

/** The month's weeks, Monday first, filled up with days of its neighbours. */
export function monthWeeks(month: Date): Date[][] {
  const weeks: Date[][] = [];
  const end = addMonths(startOfMonth(month), 1);
  for (let d = startOfWeek(startOfMonth(month), { weekStartsOn: 1 }); d < end; d = addDays(d, 7)) {
    const monday = d;
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  }
  return weeks;
}
