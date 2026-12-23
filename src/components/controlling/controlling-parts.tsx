import { formatCurrency } from "@/lib/utils";
import Link from "next/link";
import { AutoSelect } from "@/components/ui-dark/auto-select";
import { StatusBadge } from "@/components/ui-dark/badge";
import { VIZ } from "@/components/dash-viz/colors";
import { fiscalYearLabel, fiscalYearMonths, monthLabel, periodKey, type VarianceStatus } from "@/lib/controlling-math";

const statusColor: Record<VarianceStatus, string> = {
  UNDER: VIZ.emerald,
  NEAR: VIZ.amber,
  OVER: VIZ.red,
  NO_PLAN: VIZ.muted,
};
const statusText: Record<VarianceStatus, string> = {
  UNDER: "ON_TRACK",
  NEAR: "NEAR_LIMIT",
  OVER: "OVER_BUDGET",
  NO_PLAN: "NO_PLAN",
};

export function VarianceBadge({ status }: { status: VarianceStatus }) {
  return <StatusBadge status={statusText[status]} color={statusColor[status]} />;
}

/** Thin bar of budget used, capped visually at 100% with the overflow in red. */
export function UsageBar({ used, status }: { used: number | null; status: VarianceStatus }) {
  const pct = used === null ? 0 : Math.min(100, Math.round(used * 100));
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10 light:bg-slate-200">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: statusColor[status] }} />
      </div>
      <span className="w-12 text-right text-xs tabular-nums text-slate-400">{used === null ? "" : `${Math.round(used * 100)}%`}</span>
    </div>
  );
}

/** GET form picking a fiscal year and optionally one month of it. */
export function PeriodPicker({
  action,
  fiscalYear,
  month,
  startMonth,
  years,
}: {
  action: string;
  fiscalYear: number;
  month: string | null;
  startMonth: number;
  years: number[];
}) {
  return (
    <form method="GET" action={action} className="flex flex-wrap items-center gap-2">
      <AutoSelect name="fy" defaultValue={fiscalYear} className="w-auto" aria-label="Fiscal year">
        {years.map((y) => (
          <option key={y} value={y}>
            {fiscalYearLabel(y, startMonth)}
          </option>
        ))}
      </AutoSelect>
      <AutoSelect name="m" defaultValue={month ?? ""} className="w-auto" aria-label="Month">
        <option value="">Whole year</option>
        {fiscalYearMonths(fiscalYear, startMonth).map((p) => (
          <option key={periodKey(p)} value={periodKey(p)}>
            {monthLabel(p)}
          </option>
        ))}
      </AutoSelect>
    </form>
  );
}

export const money = (n: number) => formatCurrency(n);

/** Percentages with a true minus sign, never a hyphen. */
export const percent = (n: number) => `${n < 0 ? "\u2212" : ""}${Math.abs(n)}%`;
