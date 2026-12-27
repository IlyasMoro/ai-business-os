import Link from "next/link";
import { BUCKETS, type Aged, type AgedRow } from "@/lib/ageing";
import { formatCurrency } from "@/lib/utils";
import { bodyRow, headRow, strong, tdNum, th, thNum } from "./frame";

const LATE: Record<string, string> = { d60: "text-amber-400 light:text-amber-800", d90: "text-red-400 light:text-red-700", older: "text-red-400 light:text-red-700" };
const money = (n: number) => (n === 0 ? "" : formatCurrency(n));

/** Money per person by how late it is. */
export function AgeingTable({ who, rows, total, href, action }: { who: string; rows: AgedRow[]; total: Aged; href: (id: string) => string; action?: (row: AgedRow) => React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className={headRow}>
            <th className={th}>{who}</th>
            {BUCKETS.map((b) => (
              <th key={b.key} className={thNum}>
                {b.label}
              </th>
            ))}
            <th className={thNum}>Total</th>
            {action && <th className="px-5 py-3" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={bodyRow}>
              <td className="px-5 py-3">
                <Link href={href(r.id)} className={`${strong} hover:text-blue-400`}>
                  {r.name}
                </Link>
                {r.oldest > 0 && <span className="block text-xs text-slate-500">oldest {r.oldest} {r.oldest === 1 ? "day" : "days"} late</span>}
              </td>
              {BUCKETS.map((b) => (
                <td key={b.key} className={`${tdNum} ${r[b.key] ? (LATE[b.key] ?? "") : ""}`}>
                  {money(r[b.key])}
                </td>
              ))}
              <td className={`${tdNum} ${strong}`}>{formatCurrency(r.total)}</td>
              {action && <td className="px-5 py-3 text-right">{action(r)}</td>}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t border-white/[0.12] light:border-slate-300">
            <td className={`px-5 py-3 ${strong}`}>Together</td>
            {BUCKETS.map((b) => (
              <td key={b.key} className={`${tdNum} font-semibold`}>
                {money(total[b.key])}
              </td>
            ))}
            <td className={`${tdNum} ${strong}`}>{formatCurrency(total.total)}</td>
            {action && <td />}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
