"use client";

import { useState } from "react";
import { Minus, Plus } from "@/components/ui/icons";
import { priceText } from "@/lib/currency";
import { useCurrency } from "@/components/billing/currency";
import { ENTERPRISE, enterpriseQuote, enterpriseUnitPrice, normalizeEnterprise, type EnterpriseConfig, type EnterprisePart } from "@/lib/enterprise";
import type { BillingInterval } from "@/lib/plans";
import type { Currency } from "@/lib/currency";
import { cn } from "@/lib/utils";

/* The Enterprise plan builder: users, branches, the EDI add on and AI
   request packs, with the price worked out as you go (lib/enterprise.ts).
   On the pricing page it is an estimate ("landing" tone, white card); on
   Billing it posts the choice to buyEnterprise ("app" tone, dark glass). */

const TONES = {
  landing: {
    label: "text-[13px] font-semibold text-[#3b4a63]",
    value: "font-bold tabular-nums text-[#0b1f5e]",
    muted: "text-[#6b7686]",
    box: "border-[#d5dce5] bg-[#f6f8fb]",
    step: "border-[#d5dce5] bg-white text-[#0b1f5e] hover:bg-[#eef2f7]",
    on: "border-[#0b1f5e] bg-[#0b1f5e] text-white",
    toggle: "bg-[#c3ccd8] checked:bg-[#0891b2]",
    line: "border-[#e6e9ee]",
  },
  app: {
    label: "text-sm font-medium text-slate-300 light:text-slate-700",
    value: "font-semibold tabular-nums text-slate-50 light:text-slate-900",
    muted: "text-slate-400 light:text-slate-500",
    box: "border-white/[0.08] bg-white/[0.03] light:border-slate-200 light:bg-slate-50",
    step: "border-white/10 bg-white/[0.04] text-slate-100 hover:bg-white/10 light:border-slate-300 light:bg-white light:text-slate-800",
    on: "border-cyan-400 bg-cyan-400 text-[#0a1428]",
    toggle: "bg-white/20 checked:bg-cyan-400 light:bg-slate-300 light:checked:bg-cyan-500",
    line: "border-white/[0.06] light:border-slate-200",
  },
} as const;

const TEAM_SIZES = [75, 100, 200, 300, 500];

/** The number of users, typed. It is brought into range when you leave the
 * box, so "1" on the way to "120" doesn't jump to 40. */
function UsersInput({ id, value, min, onCommit, className }: { id: string; value: number; min: number; onCommit: (n: number) => void; className: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft) onCommit(Number(draft));
    setDraft(null);
  };
  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      maxLength={3}
      value={draft ?? String(value)}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const text = e.target.value.replace(/\D/g, "");
        setDraft(text);
        const n = Number(text);
        if (n >= min && n <= ENTERPRISE.maxUsers) onCommit(n);
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        // Enter sets the number; it must not buy the plan.
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        }
      }}
      className={cn("h-8 w-14 rounded-md border text-center text-sm font-bold tabular-nums focus-visible:outline-2 focus-visible:outline-cyan-500", className)}
    />
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  onChange,
  tone,
  shown,
  input,
}: {
  label: string;
  value: number;
  /** What to show instead of the count, e.g. the requests the packs add up to. */
  shown?: string;
  /** A box to type in, in place of the count. */
  input?: React.ReactNode;
  min: number;
  max: number;
  /** Called with +1 or -1. */
  onChange: (delta: number) => void;
  tone: (typeof TONES)[keyof typeof TONES];
}) {
  const btn = cn("flex h-7 w-7 items-center justify-center rounded-md border transition-colors disabled:opacity-40", tone.step);
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" className={btn} onClick={() => onChange(-1)} disabled={value <= min} aria-label={`Fewer ${label.toLowerCase()}`}>
        <Minus className="h-3.5 w-3.5" />
      </button>
      {input ?? (
        <span className={cn("min-w-8 text-center", tone.value)} aria-live="polite">
          {shown ?? value}
        </span>
      )}
      <button type="button" className={btn} onClick={() => onChange(1)} disabled={value >= max} aria-label={`More ${label.toLowerCase()}`}>
        <Plus className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function EnterpriseBuilder({
  tone: toneName,
  interval,
  initial,
  minUsers = ENTERPRISE.minUsers,
  minBranches = 1,
  currency: fixedCurrency,
  children,
}: {
  tone: keyof typeof TONES;
  interval: BillingInterval;
  initial?: EnterpriseConfig;
  /** At least the team's people and active branches, on Billing. */
  minUsers?: number;
  minBranches?: number;
  /** What a paying company already pays in; otherwise the visitor's choice. */
  currency?: Currency;
  /** Rendered under the price, e.g. the form's submit button. */
  children?: React.ReactNode;
}) {
  const tone = TONES[toneName];
  const lowUsers = Math.max(ENTERPRISE.minUsers, Math.min(minUsers, ENTERPRISE.maxUsers));
  const [config, setConfig] = useState<EnterpriseConfig>(() =>
    normalizeEnterprise({
      ...(initial ?? {}),
      users: Math.max(initial?.users ?? 0, lowUsers),
      branches: Math.max(initial?.branches ?? ENTERPRISE.includedBranches, minBranches),
    })
  );
  // From the latest state, so quick repeated clicks each count.
  const update = (patch: Partial<EnterpriseConfig> | ((c: EnterpriseConfig) => Partial<EnterpriseConfig>)) =>
    setConfig((prev) => {
      const next = normalizeEnterprise({ ...prev, ...(typeof patch === "function" ? patch(prev) : patch) });
      next.users = Math.max(next.users, lowUsers);
      next.branches = Math.max(next.branches, minBranches);
      return next;
    });
  const picked = useCurrency();
  const currency = fixedCurrency ?? picked;
  const money = (n: number) => priceText(n, currency);
  const unit = (part: EnterprisePart) => money(enterpriseUnitPrice(part, "monthly", currency));
  const quote = enterpriseQuote(config, interval, currency);
  const per = interval === "monthly" ? "month" : "year";
  const aiTotal = ENTERPRISE.aiIncluded + config.aiPacks * ENTERPRISE.aiPackSize;

  return (
    <div className="space-y-4">
      {/* What the form posts. */}
      <input type="hidden" name="users" value={config.users} />
      <input type="hidden" name="branches" value={config.branches} />
      <input type="hidden" name="aiPacks" value={config.aiPacks} />
      <input type="hidden" name="interval" value={interval} />
      <input type="hidden" name="currency" value={currency} />
      {config.edi && <input type="hidden" name="edi" value="on" />}

      <div className={cn("space-y-4 rounded-xl border p-4", tone.box)}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <label htmlFor={`ent-users-${toneName}`} className={tone.label}>
                Users
              </label>
              <p className={cn("text-xs", tone.muted)}>
                {unit("user")} each a {interval === "monthly" ? "month" : "month, billed yearly"}, {lowUsers} or more
              </p>
            </div>
            <Stepper
              label="Users"
              value={config.users}
              min={lowUsers}
              max={ENTERPRISE.maxUsers}
              onChange={(delta) => update((c) => ({ users: c.users + delta }))}
              tone={tone}
              input={<UsersInput id={`ent-users-${toneName}`} value={config.users} min={lowUsers} onCommit={(users) => update({ users })} className={tone.step} />}
            />
          </div>
          {/* Jump to a team size, instead of pressing + a hundred times. */}
          <div className="mt-3 grid auto-cols-fr grid-flow-col gap-1.5" role="group" aria-label="Team size">
            {[lowUsers, ...TEAM_SIZES.filter((n) => n > lowUsers)].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={config.users === n}
                aria-label={`${n} users`}
                onClick={() => update({ users: n })}
                className={cn(
                  "rounded-md border px-1 py-1.5 text-xs font-semibold tabular-nums transition-colors",
                  config.users === n ? tone.on : tone.step
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className={tone.label}>Branches</p>
            <p className={cn("text-xs", tone.muted)}>
              {ENTERPRISE.includedBranches} included, then {unit("branch")} each
            </p>
          </div>
          <Stepper label="Branches" value={config.branches} min={Math.max(1, minBranches)} max={ENTERPRISE.maxBranches} onChange={(delta) => update((c) => ({ branches: c.branches + delta }))} tone={tone} />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className={tone.label}>AI assistant requests a month</p>
            <p className={cn("text-xs", tone.muted)}>
              {ENTERPRISE.aiIncluded.toLocaleString("en-US")} included, then {unit("ai")} per {ENTERPRISE.aiPackSize}
            </p>
          </div>
          <Stepper shown={aiTotal.toLocaleString("en-US")} label="AI request packs" value={config.aiPacks} min={0} max={ENTERPRISE.maxAiPacks} onChange={(delta) => update((c) => ({ aiPacks: c.aiPacks + delta }))} tone={tone} />
        </div>

        <label className="flex cursor-pointer items-center justify-between gap-3">
          <span>
            <span className={cn("block", tone.label)}>EDI with your trading partners</span>
            <span className={cn("block text-xs", tone.muted)}>Add on, {unit("edi")} a month</span>
          </span>
          {/* A checkbox drawn as a switch. */}
          <input
            type="checkbox"
            role="switch"
            checked={config.edi}
            onChange={(e) => update({ edi: e.target.checked })}
            className={cn(
              "relative h-6 w-11 shrink-0 cursor-pointer appearance-none rounded-full transition-colors",
              "before:absolute before:left-0.5 before:top-0.5 before:h-5 before:w-5 before:rounded-full before:bg-white before:shadow before:transition-transform checked:before:translate-x-5",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500",
              tone.toggle
            )}
          />
        </label>
      </div>

      <div>
        <ul className={cn("space-y-1 text-xs", tone.muted)}>
          {quote.lines.map((l) => (
            <li key={l.part} className="flex justify-between gap-3">
              <span>
                {l.label}
                {l.quantity > 1 && l.part !== "ai" && ` × ${money(l.unit)}`}
              </span>
              <span className="tabular-nums">{money(l.amount)}</span>
            </li>
          ))}
        </ul>
        <p className={cn("mt-2 flex items-baseline justify-between border-t pt-2", tone.line)}>
          <span className={tone.label}>Total</span>
          <span className={cn("text-lg", tone.value)}>
            {money(quote.total)}
            <span className={cn("text-xs font-normal", tone.muted)}> / {per}</span>
          </span>
        </p>
      </div>

      {children}
    </div>
  );
}
