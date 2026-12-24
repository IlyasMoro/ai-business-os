"use client";

import Link from "next/link";
import { useState } from "react";
import { normalizeEmail, normalizeName } from "@/lib/crm-duplicates";
import { Merge } from "@/components/ui/icons";
import { Button } from "@/components/ui-dark/button";
import { cn } from "@/lib/utils";

export type DuplicateRecord = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  owner: string | null;
  createdAt: string;
  deals: number;
  orders: number;
  activities: number;
  quotes: number;
};

/** One group of likely duplicates: pick the record to keep, then merge the
 * rest into it, or say they aren't duplicates. */
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The records that share an email or a name with the one kept. */
function sureMatches(records: DuplicateRecord[], keepId: string): string[] {
  const keep = records.find((r) => r.id === keepId)!;
  const [email, name] = [normalizeEmail(keep.email), normalizeName(keep.name)];
  return records.filter((r) => r.id !== keepId && ((email && normalizeEmail(r.email) === email) || (name && normalizeName(r.name) === name))).map((r) => r.id);
}

export function DuplicateGroup({
  records,
  reasons,
  suggestedKeepId,
  merge,
  dismiss,
}: {
  records: DuplicateRecord[];
  reasons: string[];
  suggestedKeepId: string;
  merge: (formData: FormData) => Promise<void>;
  dismiss: (formData: FormData) => Promise<void>;
}) {
  const [keepId, setKeepId] = useState(suggestedKeepId);
  // Ticked records are merged into the kept one. Only a shared email or name
  // is ticked to begin with: many businesses can share one phone number.
  const [ticked, setTicked] = useState(() => new Set(sureMatches(records, suggestedKeepId)));
  const keep = records.find((r) => r.id === keepId)!;
  const merging = records.filter((r) => r.id !== keepId && ticked.has(r.id));
  const count = merging.length === 1 ? "1 record" : `${merging.length} records`;

  const chooseKeep = (id: string) => {
    setKeepId(id);
    setTicked(new Set(sureMatches(records, id)));
  };
  const toggle = (id: string) =>
    setTicked((t) => {
      const next = new Set(t);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div className="rounded-2xl border border-white/[0.09] p-5 glass light:border-white/80">
      <div className="flex flex-wrap items-center gap-2">
        {reasons.map((r) => (
          <span key={r} className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-300 light:text-amber-700">
            {r}
          </span>
        ))}
        <span className="text-xs text-slate-500">Choose the record to keep, then tick the ones that are the same customer</span>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {records.map((r) => {
          const on = r.id === keepId;
          const joins = !on && ticked.has(r.id);
          return (
            <div
              key={r.id}
              className={cn(
                "flex gap-3 rounded-xl border p-3 text-sm transition-colors",
                on ? "border-cyan-400/60 bg-cyan-400/10" : joins ? "border-amber-400/50 bg-amber-400/[0.06]" : "border-white/[0.08] light:border-slate-200"
              )}
            >
              <input
                type="checkbox"
                aria-label={on ? `${r.name} is kept` : `Merge ${r.name}`}
                checked={on || joins}
                disabled={on}
                onChange={() => toggle(r.id)}
                className="mt-1 h-4 w-4 cursor-pointer accent-cyan-500 disabled:cursor-default"
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <Link href={`/dashboard/crm/${r.id}`} target="_blank" className="truncate font-semibold text-slate-50 hover:text-blue-400 light:text-slate-900">
                    {r.name}
                  </Link>
                  {on ? (
                    <span className="shrink-0 rounded-full bg-cyan-400 px-2 py-0.5 text-[11px] font-semibold text-[#0a1428]">Keep</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => chooseKeep(r.id)}
                      className="shrink-0 rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-cyan-400/60 hover:text-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 light:border-slate-300 light:text-slate-600 light:hover:text-slate-900"
                    >
                      Keep this one
                    </button>
                  )}
                </span>
                <span className="mt-1 block truncate text-slate-400 light:text-slate-500">{r.email ?? "No email"}</span>
                <span className="block truncate text-slate-400 light:text-slate-500">
                  {[r.phone, r.company].filter(Boolean).join(" · ") || "No phone or company"}
                </span>
                <span className="mt-2 block text-xs text-slate-500">
                  {plural(r.deals, "deal")} · {plural(r.quotes, "quote")} · {plural(r.orders, "order")} · {plural(r.activities, "activity", "activities")}
                </span>
                <span className="block text-xs text-slate-500">
                  Added {r.createdAt}
                  {r.owner ? ` · ${r.owner}` : ""}
                </span>
              </span>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-400 light:text-slate-500">
          {merging.length === 0 ? (
            "Tick the records that are the same customer."
          ) : (
            <>
              Everything from {merging.length <= 3 ? merging.map((r) => r.name).join(", ") : count} moves to{" "}
              <span className="font-medium text-slate-200 light:text-slate-800">{keep.name}</span>. Blank details are filled in from{" "}
              {merging.length === 1 ? "it" : "them"}.
            </>
          )}
        </p>
        <div className="flex items-center gap-2">
          <form action={dismiss}>
            {records.map((r) => (
              <input key={r.id} type="hidden" name="ids" value={r.id} />
            ))}
            <Button type="submit" variant="ghost">
              Not duplicates
            </Button>
          </form>
          <form
            action={merge}
            onSubmit={(e) => {
              if (!confirm(`Merge ${merging.map((r) => r.name).join(", ")} into ${keep.name}? This can't be undone.`)) e.preventDefault();
            }}
          >
            <input type="hidden" name="keepId" value={keepId} />
            {[keep, ...merging].map((r) => (
              <input key={r.id} type="hidden" name="ids" value={r.id} />
            ))}
            <Button type="submit" disabled={merging.length === 0}>
              <Merge className="h-4 w-4" />
              Merge
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
