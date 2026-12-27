"use client";

import { useActionState, useRef, useState } from "react";
import { Button } from "@/components/ui-dark/button";
import { Input, Label, Select } from "@/components/ui-dark/input";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { SuggestInput } from "@/components/ui-dark/suggest-input";
import { Upload } from "@/components/ui/icons";
import { bookLine, ignoreLine, importBankFile, matchLine } from "@/lib/actions/bank";

/** Choosing the file imports it at once. */
export function BankImportForm({ accountId }: { accountId: string }) {
  const [state, action, pending] = useActionState(importBankFile, undefined);
  const form = useRef<HTMLFormElement>(null);
  const file = useRef<HTMLInputElement>(null);
  return (
    <form ref={form} action={action}>
      <input type="hidden" name="account" value={accountId} />
      <input ref={file} type="file" name="file" accept=".csv,.ofx,.qfx,.txt,text/csv" className="sr-only" aria-label="Bank statement file" onChange={(e) => e.target.files?.length && form.current?.requestSubmit()} />
      <Button type="button" disabled={pending} onClick={() => file.current?.click()}>
        <Upload className="h-4 w-4" />
        {pending ? "Reading..." : "Import statement"}
      </Button>
      {state?.message && (
        <p role="alert" className="mt-2 max-w-sm text-sm text-red-400 light:text-red-700">
          {state.message}
        </p>
      )}
    </form>
  );
}

type Choice = { key: string; label: string };

/** What to do with a line AIBOS has no good answer for. */
export function BankLineChoices({ lineId, accountId, moneyIn, categories, learned, open }: { lineId: string; accountId: string; moneyIn: boolean; categories: string[]; learned: string | null; open: Choice[] }) {
  const [what, setWhat] = useState<"book" | "pay" | "skip">("book");
  const [category, setCategory] = useState(learned ?? "");
  const tab = (key: typeof what, label: string) => (
    <button
      type="button"
      aria-pressed={what === key}
      onClick={() => setWhat(key)}
      className={`rounded-full px-3 py-1 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${what === key ? "bg-cyan-400 font-semibold text-[#0a1428]" : "text-slate-400 hover:bg-white/5 hover:text-slate-100 light:text-slate-600 light:hover:bg-slate-100"}`}
    >
      {label}
    </button>
  );
  const hidden = <input type="hidden" name="account" value={accountId} />;
  return (
    <div className="mt-3 rounded-xl border border-white/[0.09] bg-white/[0.02] p-3 light:border-slate-200 light:bg-slate-50">
      <div className="flex flex-wrap gap-1">
        {tab("book", moneyIn ? "Other income" : "A cost")}
        {tab("pay", moneyIn ? "For an invoice" : "For a supplier bill")}
        {tab("skip", "Leave it out")}
      </div>
      {what === "book" && (
        <form action={bookLine.bind(null, lineId)} className="mt-3 flex flex-wrap items-end gap-2">
          {hidden}
          <div className="min-w-0 flex-1 basis-56">
            <Label htmlFor={`cat-${lineId}`}>{moneyIn ? "What was it" : "What was it for"}</Label>
            <SuggestInput id={`cat-${lineId}`} name="category" options={categories} value={category} onValue={setCategory} required placeholder={moneyIn ? "Interest, refund..." : "Fuel, rent, bank charges..."} />
          </div>
          <SubmitButton pendingText="Saving...">Add to the books</SubmitButton>
        </form>
      )}
      {what === "pay" &&
        (open.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">{moneyIn ? "There are no unpaid invoices this big." : "There are no unpaid bills this big. Add the bill first under Supplier bills."}</p>
        ) : (
          <form action={matchLine.bind(null, lineId, null)} className="mt-3 flex flex-wrap items-end gap-2">
            {hidden}
            <div className="min-w-0 flex-1 basis-56">
              <Label htmlFor={`pay-${lineId}`}>{moneyIn ? "Invoice" : "Bill"}</Label>
              <Select id={`pay-${lineId}`} name="key" defaultValue="" required>
                <option value="" disabled>
                  Choose
                </option>
                {open.map((o) => (
                  <option key={o.key} value={o.key}>
                    {o.label}
                  </option>
                ))}
              </Select>
            </div>
            <SubmitButton pendingText="Saving...">Record payment</SubmitButton>
          </form>
        ))}
      {what === "skip" && (
        <form action={ignoreLine.bind(null, lineId)} className="mt-3 flex flex-wrap items-end gap-2">
          {hidden}
          <div className="min-w-0 flex-1 basis-56">
            <Label htmlFor={`note-${lineId}`}>Why</Label>
            <Input id={`note-${lineId}`} name="note" required maxLength={200} placeholder="Moved to my savings account" />
          </div>
          <SubmitButton variant="secondary" pendingText="Saving...">
            Leave out
          </SubmitButton>
        </form>
      )}
    </div>
  );
}
