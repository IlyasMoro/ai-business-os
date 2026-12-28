/* The alarm clock in the top bar: what rings, and when. Pure. */

export type Alarm = {
  id: string;
  title: string;
  detail: string;
  /** Where it lives; own reminders live only in the clock. */
  href?: string;
  /** Milliseconds. */
  at: number;
};

/** How far ahead the clock looks. */
export const ALARM_HOURS = 24;
const HOUR = 3_600_000;
/** South Africa has one time all year. */
const SA = 2 * HOUR;
const DAY = 24 * HOUR;

/** What a person types as a time ("9", "930", "9:30", "21h15"), as minutes
 * after midnight, or null. */
export function parseTime(text: string): number | null {
  const m = /^(\d{1,2})(?:\s*[:h.]?\s*(\d{2}))?$/.exec(text.trim());
  if (!m) return null;
  const [h, min] = [Number(m[1]), Number(m[2] ?? 0)];
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** The next time the clock in South Africa shows that: today, or tomorrow. */
export function nextAt(minutes: number, now: number): number {
  const midnight = Math.floor((now + SA) / DAY) * DAY - SA;
  const at = midnight + minutes * 60_000;
  return at > now ? at : at + DAY;
}

/** Splits alarms into what rings now and what comes next. Something that
 * passed while AIBOS was closed still rings: a company event for ten
 * minutes, an own reminder for twelve hours. */
export function sortAlarms(shared: Alarm[], own: Alarm[], done: string[], now: number) {
  const open = [...shared.map((a) => ({ ...a, own: false })), ...own.map((a) => ({ ...a, own: true }))]
    .filter((a) => !done.includes(a.id))
    .sort((a, b) => a.at - b.at);
  return {
    ringing: open.filter((a) => a.at <= now && now - a.at < (a.own ? 12 * HOUR : HOUR / 6)),
    next: open.filter((a) => a.at > now && a.at - now <= ALARM_HOURS * HOUR),
  };
}
