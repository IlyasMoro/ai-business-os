"use client";

import { useRef } from "react";
import { toggleAutomation } from "@/lib/actions/automation";

type ToggleKey =
  | "overdueInvoiceReminders"
  | "lowStockReorder"
  | "staleTicketEscalation"
  | "staleLeadCleanup"
  | "creditLimitWarnings"
  | "draftInvoiceOnFulfil"
  | "lateOrderAlerts"
  | "lotExpiryAlerts";

export function AutomationToggle({
  toggleKey,
  enabled,
  label,
  description,
  needsEmail = false,
}: {
  toggleKey: ToggleKey;
  enabled: boolean;
  label: string;
  description: string;
  /** The rule sends email, and email can't be sent yet. */
  needsEmail?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const action = toggleAutomation.bind(null, toggleKey);

  return (
    <form ref={formRef} action={action} className="flex items-center justify-between gap-4 py-4">
      <div>
        <p className="font-medium text-slate-50 light:text-slate-900">
          {label}
          {needsEmail && (
            <span className="ml-2 inline-block rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 align-middle text-xs font-medium text-amber-300 light:text-amber-700">
              Needs email
            </span>
          )}
        </p>
        <p className="mt-0.5 text-sm text-slate-400 light:text-slate-500">{description}</p>
      </div>
      <input ref={hiddenRef} type="hidden" name="enabled" defaultValue={enabled ? "true" : "false"} />
      <label className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full bg-white/10 transition-colors has-[:checked]:bg-cyan-400 light:has-[:checked]:bg-cyan-500">
        <input
          type="checkbox"
          defaultChecked={enabled}
          aria-label={label}
          className="peer sr-only"
          onChange={(e) => {
            if (hiddenRef.current) hiddenRef.current.value = e.target.checked ? "true" : "false";
            formRef.current?.requestSubmit();
          }}
        />
        <span className="absolute left-1 h-4 w-4 rounded-full bg-slate-300 transition-transform peer-checked:translate-x-5 peer-checked:bg-white" />
      </label>
    </form>
  );
}
