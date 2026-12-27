/* When a repeat invoice comes round. Pure; days are UTC midnights. */

export type Every = "WEEK" | "MONTH" | "QUARTER" | "YEAR";
export const EVERY_LABEL: Record<Every, string> = { WEEK: "Every week", MONTH: "Every month", QUARTER: "Every 3 months", YEAR: "Every year" };

/** The date after `date`. `anchorDay` is the day of the month it is meant
 * for: the 31st falls on 28 February and is the 31st again in March. */
export function nextAfter(date: Date, every: Every, anchorDay: number): Date {
  if (every === "WEEK") return new Date(date.getTime() + 7 * 86_400_000);
  const months = every === "MONTH" ? 1 : every === "QUARTER" ? 3 : 12;
  const [y, m] = [date.getUTCFullYear(), date.getUTCMonth() + months];
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(anchorDay, last)));
}

/** What a repeat invoice brings in per month, for the overview. */
export function perMonth(total: number, every: Every): number {
  const factor = { WEEK: 52 / 12, MONTH: 1, QUARTER: 1 / 3, YEAR: 1 / 12 }[every];
  return Math.round(total * factor * 100) / 100;
}
