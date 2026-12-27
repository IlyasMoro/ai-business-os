"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui-dark/button";
import { Input, Label, Select } from "@/components/ui-dark/input";
import { SettingToggle } from "@/components/ui-dark/setting-toggle";
import { BranchSelect, type BranchPicker } from "@/components/layout/branch-select";
import { Plus, Trash2 } from "@/components/ui/icons";
import { saveRepeat } from "@/lib/actions/repeat";
import { EVERY_LABEL } from "@/lib/repeat";
import { formatCurrency } from "@/lib/utils";

type Row = { key: number; productId: string; description: string; quantity: string; unitPrice: string };
export type RepeatDefaults = { customerId: string; every: string; nextDate: string; endDate: string; dueDays: number; taxRate: number; autoSend: boolean; note: string; lines: { productId: string | null; description: string; quantity: number; unitPrice: number }[] };

export function RepeatForm({ id, defaults, customers, products, branches }: { id: string | null; defaults: RepeatDefaults; customers: { id: string; name: string }[]; products: { id: string; name: string; unitPrice: number }[]; branches: BranchPicker | null }) {
  const [state, action, pending] = useActionState(saveRepeat.bind(null, id), undefined);
  const [rows, setRows] = useState<Row[]>(() => (defaults.lines.length ? defaults.lines : [{ productId: null, description: "", quantity: 1, unitPrice: 0 }]).map((l, i) => ({ key: i, productId: l.productId ?? "", description: l.description, quantity: String(l.quantity), unitPrice: l.unitPrice ? String(l.unitPrice) : "" })));
  const [tax, setTax] = useState(String(defaults.taxRate));
  const set = (key: number, over: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...over } : r)));
  const net = rows.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.unitPrice) || 0), 0);

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lines" value={JSON.stringify(rows)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="customerId">Customer</Label>
          <Select id="customerId" name="customerId" required defaultValue={defaults.customerId}>
            <option value="" disabled>
              Select a customer
            </option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="every">How often</Label>
          <Select id="every" name="every" defaultValue={defaults.every}>
            {Object.entries(EVERY_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="nextDate">Next invoice on</Label>
          <Input id="nextDate" name="nextDate" type="date" required defaultValue={defaults.nextDate} />
        </div>
        <div>
          <Label htmlFor="endDate">Last one before</Label>
          <Input id="endDate" name="endDate" type="date" defaultValue={defaults.endDate} />
          <p className="mt-1 text-xs text-slate-500">Leave empty to go on until you stop it.</p>
        </div>
        <div>
          <Label htmlFor="dueDays">Days to pay</Label>
          <Input id="dueDays" name="dueDays" type="number" min="0" max="365" step="1" required defaultValue={defaults.dueDays} />
        </div>
        <div>
          <Label htmlFor="taxRate">VAT (%)</Label>
          <Input id="taxRate" name="taxRate" type="number" min="0" max="100" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} />
        </div>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-300 light:text-slate-600">What is on it</legend>
        <ul className="space-y-3">
          {rows.map((r, i) => (
            <li key={r.key} className="grid grid-cols-2 gap-2 sm:grid-cols-[1.2fr_1.6fr_5rem_7rem_2.25rem]">
              <Select
                aria-label={`Product, line ${i + 1}`}
                className="col-span-2 sm:col-span-1"
                value={r.productId}
                onChange={(e) => {
                  const p = products.find((x) => x.id === e.target.value);
                  set(r.key, p ? { productId: p.id, description: p.name, unitPrice: String(p.unitPrice) } : { productId: "" });
                }}
              >
                <option value="">No product</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <Input aria-label={`Description, line ${i + 1}`} className="col-span-2 sm:col-span-1" required maxLength={500} placeholder="Monthly service" value={r.description} onChange={(e) => set(r.key, { description: e.target.value })} />
              <Input aria-label={`Quantity, line ${i + 1}`} type="number" min="0.001" step="any" required value={r.quantity} onChange={(e) => set(r.key, { quantity: e.target.value })} />
              <Input aria-label={`Price, line ${i + 1}`} type="number" min="0" step="0.01" required placeholder="Price" value={r.unitPrice} onChange={(e) => set(r.key, { unitPrice: e.target.value })} />
              {rows.length > 1 && (
                <button type="button" aria-label={`Remove line ${i + 1}`} onClick={() => setRows((l) => l.filter((x) => x.key !== r.key))} className="flex h-9 w-9 items-center justify-center rounded-md text-red-400 hover:bg-red-500/10 light:text-red-700">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center justify-between gap-3">
          <Button type="button" variant="ghost" onClick={() => setRows((l) => [...l, { key: Math.max(...l.map((x) => x.key)) + 1, productId: "", description: "", quantity: "1", unitPrice: "" }])}>
            <Plus className="h-4 w-4" />
            Add line
          </Button>
          <p className="text-sm text-slate-400 light:text-slate-500">
            Each time <span className="font-semibold tabular-nums text-slate-50 light:text-slate-900">{formatCurrency(net * (1 + (Number(tax) || 0) / 100))}</span>
          </p>
        </div>
      </fieldset>

      <SettingToggle name="autoSend" label="Email it by itself" description="The customer gets it on the day. Off, it waits as a draft for you to check and send." defaultChecked={defaults.autoSend} />
      {branches && !id && <BranchSelect {...branches} />}
      <div>
        <Label htmlFor="note">Note for yourself</Label>
        <Input id="note" name="note" maxLength={300} defaultValue={defaults.note} />
      </div>
      {state?.message && (
        <p role="alert" className="text-sm text-red-400 light:text-red-700">
          {state.message}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving..." : "Save repeat invoice"}
      </Button>
    </form>
  );
}
