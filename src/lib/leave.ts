/* Leave: working days, public holidays and what is left of each kind. The
   starting amounts are the legal minimum in South Africa's Basic Conditions
   of Employment Act: 15 working days of annual leave a year on a five day
   week (18 on six), six weeks of sick leave in 36 months, and 3 days of
   family responsibility leave a year. Dates are days in UTC, as stored. */

export const LEAVE_TYPES = ["ANNUAL", "SICK", "FAMILY", "PARENTAL", "UNPAID", "OTHER"] as const;
export type LeaveType = (typeof LEAVE_TYPES)[number];

export const LEAVE_LABEL: Record<LeaveType, string> = {
  ANNUAL: "Annual leave",
  SICK: "Sick leave",
  FAMILY: "Family responsibility",
  PARENTAL: "Parental leave",
  UNPAID: "Unpaid leave",
  OTHER: "Other leave",
};

export type LeaveRules = { daysPerWeek: number; annualDays: number; sickDays: number; familyDays: number };

export const legalMinimum = (daysPerWeek: number): LeaveRules =>
  daysPerWeek === 6 ? { daysPerWeek: 6, annualDays: 18, sickDays: 36, familyDays: 3 } : { daysPerWeek: 5, annualDays: 15, sickDays: 30, familyDays: 3 };

const DAY = 86_400_000;
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
const key = (d: Date) => d.toISOString().slice(0, 10);

/** Easter Sunday (the usual Gregorian calculation). */
function easter(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return utc(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** South Africa's public holidays in a year, as "2026-12-25". One that falls
 * on a Sunday moves the day off to the Monday. Days declared for one year
 * only, such as an election day, are not known here. */
export function publicHolidays(year: number): Set<string> {
  const e = easter(year).getTime();
  const fixed: [number, number][] = [[0, 1], [2, 21], [3, 27], [4, 1], [5, 16], [7, 9], [8, 24], [11, 16], [11, 25], [11, 26]];
  const days = [new Date(e - 2 * DAY), new Date(e + DAY)];
  for (const [m, d] of fixed) {
    const day = utc(year, m, d);
    days.push(day);
    if (day.getUTCDay() === 0) days.push(new Date(day.getTime() + DAY));
  }
  return new Set(days.map(key));
}

/** Working days from the first to the last day, both included. Public
 * holidays are left out: they don't use up leave. */
export function workingDays(start: Date, end: Date, daysPerWeek: number, { holidays = true } = {}): number {
  let n = 0;
  let year = 0;
  let off = new Set<string>();
  for (let t = start.getTime(); t <= end.getTime(); t += DAY) {
    const d = new Date(t);
    if (d.getUTCFullYear() !== year) {
      year = d.getUTCFullYear();
      off = holidays ? publicHolidays(year) : new Set();
    }
    const weekday = d.getUTCDay();
    if (weekday === 0 || (weekday === 6 && daysPerWeek < 6) || off.has(key(d))) continue;
    n++;
  }
  return n;
}

/** `months` after a day; the 31st becomes the last day of a shorter month. */
function addMonths(d: Date, months: number): Date {
  const last = utc(d.getUTCFullYear(), d.getUTCMonth() + months + 1, 0).getUTCDate();
  return utc(d.getUTCFullYear(), d.getUTCMonth() + months, Math.min(d.getUTCDate(), last));
}

/** The leave cycle a day is in, counted from the day someone started. */
export function leaveCycle(hired: Date, day: Date, months: number): { start: Date; end: Date } {
  let n = 0;
  while (addMonths(hired, (n + 1) * months) <= day) n++;
  return { start: addMonths(hired, n * months), end: new Date(addMonths(hired, (n + 1) * months).getTime() - DAY) };
}

export type LeaveRecord = { type: LeaveType; status: "REQUESTED" | "APPROVED" | "DECLINED"; startDate: Date; days: number };
export type LeaveBalance = { type: "ANNUAL" | "SICK" | "FAMILY"; allowed: number; used: number; left: number; until: Date };

/** What is left of each kind in the cycle running on `day`. Leave counts in
 * the cycle it starts in. */
export function leaveBalances(hired: Date, records: LeaveRecord[], rules: LeaveRules, day: Date): LeaveBalance[] {
  const kinds = [
    { type: "ANNUAL" as const, allowed: rules.annualDays, months: 12 },
    { type: "SICK" as const, allowed: rules.sickDays, months: 36 },
    { type: "FAMILY" as const, allowed: rules.familyDays, months: 12 },
  ];
  return kinds.map(({ type, allowed, months }) => {
    const { start, end } = leaveCycle(hired, day, months);
    const used = records.filter((r) => r.type === type && r.status === "APPROVED" && r.startDate >= start && r.startDate <= end).reduce((s, r) => s + r.days, 0);
    return { type, allowed, used, left: allowed - used, until: end };
  });
}

/** Unpaid days that fall in a pay period, and what they take off a monthly
 * salary: the salary divided by the month's working days, public holidays
 * included because those are paid. */
export function unpaidLeaveInPeriod(
  records: { startDate: Date; endDate: Date; days: number }[],
  period: { start: Date; end: Date },
  daysPerWeek: number
): { days: number; share: number } {
  let days = 0;
  for (const r of records) {
    const from = r.startDate > period.start ? r.startDate : period.start;
    const to = r.endDate < period.end ? r.endDate : period.end;
    if (from > to) continue;
    const all = workingDays(r.startDate, r.endDate, daysPerWeek);
    // Leave running past the period counts for its part of the days.
    days += all > 0 ? (r.days * workingDays(from, to, daysPerWeek)) / all : r.days;
  }
  days = Math.round(days * 100) / 100;
  const total = workingDays(period.start, period.end, daysPerWeek, { holidays: false });
  return { days, share: total > 0 ? Math.min(1, days / total) : 0 };
}
