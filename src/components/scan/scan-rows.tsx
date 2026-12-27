"use client";

import { Input } from "@/components/ui-dark/input";
import { Trash2 } from "@/components/ui/icons";
import { qtyStep, type Unit } from "@/lib/quantity";
import type { Scanned } from "./scan-list";

/** The scanned products with a box to correct each quantity. */
export function ScanRows({ items, onQuantity, onRemove, note }: { items: Scanned[]; onQuantity: (id: string, q: number) => void; onRemove: (id: string) => void; note?: (i: Scanned) => React.ReactNode }) {
  return (
    <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
      {items.map((i) => (
        <li key={i.product.id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <p className="break-words font-medium text-slate-50 light:text-slate-900">{i.product.name}</p>
            <p className="text-xs text-slate-500">{note ? note(i) : i.product.sku}</p>
          </div>
          <Input
            type="number"
            inputMode="decimal"
            min="0"
            step={qtyStep(i.product.unit as Unit)}
            aria-label={`Quantity of ${i.product.name}`}
            value={Number.isNaN(i.quantity) ? "" : i.quantity}
            onChange={(e) => onQuantity(i.product.id, e.target.value === "" ? NaN : Number(e.target.value))}
            className="w-24 text-right"
          />
          <button type="button" aria-label={`Remove ${i.product.name}`} onClick={() => onRemove(i.product.id)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-red-400 hover:bg-red-500/10 light:text-red-700">
            <Trash2 className="h-4 w-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ScanMessage({ message, children }: { message: { good: boolean; text: string } | null; children?: React.ReactNode }) {
  if (!message) return null;
  return (
    <div role="status" className={`mt-3 rounded-md border px-4 py-3 text-sm ${message.good ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 light:text-emerald-700" : "border-amber-500/30 bg-amber-500/10 text-amber-300 light:text-amber-800"}`}>
      {message.text}
      {children}
    </div>
  );
}
