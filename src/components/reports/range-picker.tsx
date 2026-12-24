import Link from "next/link";
import { Button } from "@/components/ui-dark/button";
import { fieldStyles } from "@/components/ui-dark/input";
import { REPORT_PRESETS, type ReportRange } from "@/lib/report-range";
import { cn, toDateInputValue } from "@/lib/utils";

/** A date as its own calendar day, whatever the server's time zone. */
const dayValue = (d: Date) => toDateInputValue(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())));

/** Ready made periods, or any two dates. Plain links and a plain form, so the
 * chosen period can be bookmarked and shared. */
export function RangePicker({ range }: { range: ReportRange }) {
  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Period" className="flex flex-wrap gap-1">
        {REPORT_PRESETS.map((p) => (
          <Link
            key={p.key}
            href={`/dashboard/reports?range=${p.key}`}
            aria-current={range.key === p.key ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400",
              range.key === p.key
                ? "bg-cyan-400 font-semibold text-[#0a1428]"
                : "text-slate-400 hover:bg-white/5 hover:text-slate-100 light:text-slate-600 light:hover:bg-slate-100 light:hover:text-slate-900"
            )}
          >
            {p.label}
          </Link>
        ))}
      </nav>
      {/* The key puts the new period in the boxes after a preset is chosen. */}
      <form key={range.query} method="GET" className="flex flex-wrap items-center gap-2 text-sm text-slate-400 light:text-slate-500">
        <input type="date" name="from" aria-label="From" defaultValue={dayValue(range.from)} required className={fieldStyles("w-auto")} />
        <span>to</span>
        <input type="date" name="to" aria-label="To" defaultValue={dayValue(range.to)} required className={fieldStyles("w-auto")} />
        <Button type="submit" variant="secondary">
          Show
        </Button>
      </form>
    </div>
  );
}
