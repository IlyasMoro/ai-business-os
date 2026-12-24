import Link from "next/link";
import { Badge } from "@/components/ui-dark/badge";
import { DeleteButton } from "@/components/ui-dark/delete-button";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { decideLeave, deleteLeave } from "@/lib/actions/leave";
import { LEAVE_LABEL, type LeaveType } from "@/lib/leave";
import { formatDate } from "@/lib/utils";

const STATUS = {
  REQUESTED: { label: "Waiting for approval", tone: "yellow" },
  APPROVED: { label: "Approved", tone: "green" },
  DECLINED: { label: "Declined", tone: "slate" },
} as const;

export type LeaveRow = {
  id: string;
  type: LeaveType;
  status: keyof typeof STATUS;
  startDate: Date;
  endDate: Date;
  days: number;
  note: string | null;
  employee?: { id: string; name: string };
};

export const daysText = (n: number) => `${Number(n.toFixed(2))} ${n === 1 ? "day" : "days"}`;

export function LeaveList({ rows }: { rows: LeaveRow[] }) {
  return (
    <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
      {rows.map((l) => (
        <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3 text-sm">
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2">
              {l.employee && (
                <Link href={`/dashboard/hr/${l.employee.id}`} className="font-semibold text-slate-50 hover:text-blue-400 light:text-slate-900">
                  {l.employee.name}
                </Link>
              )}
              <span className={l.employee ? "text-slate-300 light:text-slate-600" : "font-semibold text-slate-50 light:text-slate-900"}>{LEAVE_LABEL[l.type]}</span>
              <Badge tone={STATUS[l.status].tone}>{STATUS[l.status].label}</Badge>
            </p>
            <p className="mt-0.5 text-xs tabular-nums text-slate-400 light:text-slate-500">
              {formatDate(l.startDate)}
              {l.endDate > l.startDate && ` to ${formatDate(l.endDate)}`} · {daysText(l.days)}
              {l.note && ` · ${l.note}`}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {l.status === "REQUESTED" && (
              <>
                <form action={decideLeave.bind(null, l.id, "APPROVED")}>
                  <SubmitButton pendingText="Saving...">Approve</SubmitButton>
                </form>
                <form action={decideLeave.bind(null, l.id, "DECLINED")}>
                  <SubmitButton variant="ghost" pendingText="Saving...">
                    Decline
                  </SubmitButton>
                </form>
              </>
            )}
            <DeleteButton action={deleteLeave.bind(null, l.id)} confirmMessage="Delete this leave? The days go back to the balance." label="" />
          </div>
        </li>
      ))}
    </ul>
  );
}
