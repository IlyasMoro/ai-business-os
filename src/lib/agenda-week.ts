/* The next seven days in a few words, for the clock in the top bar. Pure. */

export type WeekItem = { id: string; title: string; detail: string; href: string };
export type WeekDay = { label: string; items: WeekItem[] };

const DAY = 86_400_000;
const key = (d: Date) => d.toISOString().slice(0, 10);

/** Per day, today first. Days without anything are left out, except today.
 * Someone who is away is named once, on the first of these days. `today` is midnight UTC of the
 * South African day, the way due dates are kept. */
export function weekOf(items: (WeekItem & { from: string; to?: string })[], today: Date, max = 12): { days: WeekDay[]; more: number } {
  const days: WeekDay[] = [];
  let left = max;
  let more = 0;
  for (let i = 0; i < 7; i++) {
    const day = new Date(today.getTime() + i * DAY);
    const k = key(day);
    const all = items.filter((x) => x.from === k || (i === 0 && x.to && x.from < k && x.to >= k));
    const shown = all.slice(0, Math.max(0, left));
    left -= shown.length;
    more += all.length - shown.length;
    if (i > 0 && shown.length === 0) continue;
    const label = i === 0 ? "Today" : i === 1 ? "Tomorrow" : day.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
    days.push({ label, items: shown.map(({ id, title, detail, href }) => ({ id, title, detail, href })) });
  }
  return { days, more };
}
