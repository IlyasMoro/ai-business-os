/* How late money is, for what customers owe and what suppliers are owed.
   Pure. Days count from the due date, in South African days. */

export const BUCKETS = [
  { key: "current", label: "Not due yet" },
  { key: "d30", label: "1 to 30 days" },
  { key: "d60", label: "31 to 60 days" },
  { key: "d90", label: "61 to 90 days" },
  { key: "older", label: "Over 90 days" },
] as const;
export type Bucket = (typeof BUCKETS)[number]["key"];

const dayNumber = (d: Date) => Math.floor((d.getTime() + 2 * 3_600_000) / 86_400_000);

/** Whole days past the due date; zero or less means not late. */
export const daysLate = (dueDate: Date, now: Date) => dayNumber(now) - dayNumber(dueDate);

export function bucketOf(dueDate: Date, now: Date): Bucket {
  const days = daysLate(dueDate, now);
  return days <= 0 ? "current" : days <= 30 ? "d30" : days <= 60 ? "d60" : days <= 90 ? "d90" : "older";
}

export type Aged = Record<Bucket, number> & { total: number };
export type AgedRow = Aged & { id: string; name: string; oldest: number; count: number };

const cents = (n: number) => Math.round(n * 100) / 100;
const zero = (): Aged => ({ current: 0, d30: 0, d60: 0, d90: 0, older: 0, total: 0 });

/** One row per customer or supplier, the most overdue money first. */
export function ageByPerson(items: { personId: string; name: string; dueDate: Date; owed: number }[], now: Date): { rows: AgedRow[]; total: Aged } {
  const rows = new Map<string, AgedRow>();
  const total = zero();
  for (const i of items) {
    if (i.owed <= 0) continue;
    const row = rows.get(i.personId) ?? { ...zero(), id: i.personId, name: i.name, oldest: 0, count: 0 };
    const b = bucketOf(i.dueDate, now);
    for (const t of [row, total]) {
      t[b] = cents(t[b] + i.owed);
      t.total = cents(t.total + i.owed);
    }
    row.oldest = Math.max(row.oldest, daysLate(i.dueDate, now));
    row.count++;
    rows.set(i.personId, row);
  }
  const late = (r: Aged) => r.total - r.current;
  return { rows: [...rows.values()].sort((a, b) => late(b) - late(a) || b.total - a.total), total };
}
