import { differenceInCalendarMonths, endOfDay, endOfMonth, format, isValid, max, min, parse, startOfMonth, startOfYear, subMonths } from "date-fns";

/* The dates a report covers, from the address bar. Shared by the Reports
   page, its PDF and its CSV, so all three always show the same period. */

export const REPORT_PRESETS = [
  { key: "3m", label: "3 months" },
  { key: "6m", label: "6 months" },
  { key: "12m", label: "12 months" },
  { key: "year", label: "This year" },
  { key: "tax", label: "Tax year" },
] as const;

export type ReportRangeKey = (typeof REPORT_PRESETS)[number]["key"] | "custom";

/** Longest period: more months than this no longer fit one chart. */
export const MAX_REPORT_MONTHS = 24;

export type ReportRange = {
  key: ReportRangeKey;
  from: Date;
  to: Date;
  /** "1 Jul 2026 to 31 Dec 2026" */
  label: string;
  /** The months in it, oldest first; the first and last can be part months. */
  months: { start: Date; end: Date; label: string; longLabel: string }[];
  /** For links to the same period: "range=6m" or "from=...&to=...". */
  query: string;
};

const day = (value: string | undefined) => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = parse(value, "yyyy-MM-dd", new Date(2000, 0, 1));
  return isValid(d) ? d : null;
};

export function reportRange(params: { range?: string; from?: string; to?: string }, now = new Date()): ReportRange {
  const first = day(params.from);
  const last = day(params.to);
  let key: ReportRangeKey = REPORT_PRESETS.find((p) => p.key === params.range)?.key ?? "6m";
  let from: Date;
  let to = endOfMonth(now);

  if (first && last) {
    key = "custom";
    to = endOfDay(max([first, last]));
    // Too long a period keeps its end: the latest months matter most.
    from = max([min([first, last]), startOfMonth(subMonths(to, MAX_REPORT_MONTHS - 1))]);
  } else if (key === "year") {
    from = startOfYear(now);
  } else if (key === "tax") {
    // The South African tax year starts on 1 March.
    from = new Date(now.getMonth() >= 2 ? now.getFullYear() : now.getFullYear() - 1, 2, 1);
  } else {
    from = startOfMonth(subMonths(now, parseInt(key) - 1));
  }

  const count = differenceInCalendarMonths(to, from) + 1;
  const months = Array.from({ length: count }, (_, i) => {
    const month = startOfMonth(new Date(from.getFullYear(), from.getMonth() + i, 1));
    // January carries its year once the period spans more than one.
    const label = count > 12 && (i === 0 || month.getMonth() === 0) ? format(month, "MMM yy") : format(month, "MMM");
    return { start: max([month, from]), end: min([endOfMonth(month), to]), label, longLabel: format(month, "MMMM yyyy") };
  });

  return {
    key,
    from,
    to,
    label: `${format(from, "d MMM yyyy")} to ${format(to, "d MMM yyyy")}`,
    months,
    query: key === "custom" ? `from=${format(from, "yyyy-MM-dd")}&to=${format(to, "yyyy-MM-dd")}` : `range=${key}`,
  };
}
