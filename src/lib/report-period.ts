/* The period and the financial year chosen on the accountant's reports. */
import { yearStartOf } from "@/lib/ledger";

export type BooksView = "profit" | "balance" | "trial";
export const VIEWS: { key: BooksView; label: string }[] = [
  { key: "profit", label: "Profit and loss" },
  { key: "balance", label: "Balance sheet" },
  { key: "trial", label: "Trial balance" },
];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const parse = (v: unknown) => {
  const d = typeof v === "string" && DATE.test(v) ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};

/** From and to are whole days, both included. Without a choice: this
 * financial year up to today. */
export function readPeriod(params: Record<string, string | string[] | undefined>, now = new Date()) {
  const today = new Date(iso(new Date(now.getTime() + 2 * 3_600_000)));
  const month = Number(params.start);
  const startMonth = Number.isInteger(month) && month >= 1 && month <= 12 ? month : 3;
  let to = parse(params.to) ?? today;
  let from = parse(params.from) ?? yearStartOf(to, startMonth);
  if (from > to) [from, to] = [to, from];
  const view = VIEWS.find((v) => v.key === params.view)?.key ?? "profit";
  return { view, startMonth, from, to, fromText: iso(from), toText: iso(to), end: new Date(to.getTime() + 86_400_000), yearStart: yearStartOf(to, startMonth) };
}

/** Handy periods for one press. */
export function quickPeriods(startMonth: number, now = new Date()): { label: string; from: string; to: string }[] {
  const today = new Date(iso(new Date(now.getTime() + 2 * 3_600_000)));
  const [y, m] = [today.getUTCFullYear(), today.getUTCMonth()];
  const year = yearStartOf(today, startMonth);
  const last = new Date(Date.UTC(year.getUTCFullYear() - 1, startMonth - 1, 1));
  return [
    { label: "This month", from: iso(new Date(Date.UTC(y, m, 1))), to: iso(today) },
    { label: "Last month", from: iso(new Date(Date.UTC(y, m - 1, 1))), to: iso(new Date(Date.UTC(y, m, 0))) },
    { label: "This year", from: iso(year), to: iso(today) },
    { label: "Last year", from: iso(last), to: iso(new Date(year.getTime() - 86_400_000)) },
  ];
}
