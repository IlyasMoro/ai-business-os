"use client";

import { useRef } from "react";
import { Select } from "@/components/ui-dark/input";
import { updateReportFrequency } from "@/lib/actions/automation";

const OPTIONS = [
  { value: "OFF", label: "Off" },
  { value: "WEEKLY", label: "Weekly" },
  { value: "MONTHLY", label: "Monthly" },
  { value: "QUARTERLY", label: "Quarterly" },
] as const;

export function ReportFrequencySelect({ value, needsEmail = false }: { value: string; needsEmail?: boolean }) {
  const formRef = useRef<HTMLFormElement>(null);

  return (
    <form ref={formRef} action={updateReportFrequency} className="flex items-center justify-between gap-4 py-4">
      <div>
        <p className="font-semibold text-slate-50 light:text-slate-900">
          Scheduled PDF business report
          {needsEmail && (
            <span className="ml-2 inline-block rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 align-middle text-xs font-medium text-amber-300 light:text-amber-700">
              Needs email
            </span>
          )}
        </p>
        <p className="mt-0.5 text-sm text-slate-400 light:text-slate-500">
          Emails every Owner and Admin a PDF report (revenue, expenses, order and invoice status), as often as you choose.
        </p>
      </div>
      <Select aria-label="Report frequency"
        name="reportFrequency"
        defaultValue={value}
        onChange={() => formRef.current?.requestSubmit()}
        className="w-auto shrink-0"
      >
        {OPTIONS.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </Select>
    </form>
  );
}
