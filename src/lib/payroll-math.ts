export function computeNetPay(grossPay: number, deductions: number): number {
  return grossPay - deductions;
}

export function computePayrollRunTotal(items: { netPay: number }[]): number {
  return items.reduce((sum, item) => sum + item.netPay, 0);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The whole calendar month a day is in (all in UTC, like the stored dates). */
export function monthOf(day: Date): { start: Date; end: Date } {
  return {
    start: new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1)),
    end: new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + 1, 0)),
  };
}

/** The period after this one: a whole month is followed by a whole month,
 * anything else by the same number of days. */
export function nextPeriod(start: Date, end: Date): { start: Date; end: Date } {
  const next = new Date(end.getTime() + DAY_MS);
  const month = monthOf(start);
  // By day: a stored date can carry a time.
  const day = (d: Date) => d.toISOString().slice(0, 10);
  if (day(month.start) === day(start) && day(month.end) === day(end)) return monthOf(next);
  return { start: next, end: new Date(next.getTime() + end.getTime() - start.getTime()) };
}
