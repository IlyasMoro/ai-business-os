"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui-dark/button";
import { Input } from "@/components/ui-dark/input";
import { CheckCircle2 } from "@/components/ui/icons";
import { receiveScanned } from "@/lib/actions/scan";
import { findByCode, type Scannable } from "@/lib/barcode";
import { formatQty, qtyStep, roundQty, type Unit } from "@/lib/quantity";
import { KeepPage, OfflineLine } from "@/components/offline/app-ready";
import { dropDraft, sendOrKeep, useKeepDraft, useOldDraft } from "@/components/offline/keep-draft";
import { OldDraft } from "@/components/offline/old-draft";
import { Scanner } from "./scanner";
import { ScanMessage } from "./scan-rows";

export type OrderedLine = { product: Scannable; ordered: number };

/** Checks a delivery against its purchase order, then receives what came. */
export function DeliveryScan({ purchaseOrderId, lines }: { purchaseOrderId: string; lines: OrderedLine[] }) {
  const [asked, setAsked] = useState(false);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const draft = `receive:${purchaseOrderId}`;
  const none = lines.every((l) => !counts[l.product.id]);
  const old = useOldDraft<Record<string, number>>(draft);
  useKeepDraft(draft, none ? null : counts);
  const [message, setMessage] = useState<{ good: boolean; text: string } | null>(null);
  const [state, action, pending] = useActionState(sendOrKeep(draft, receiveScanned.bind(null, purchaseOrderId)), undefined);
  const count = (id: string) => counts[id] ?? 0;
  const short = lines.filter((l) => count(l.product.id) < l.ordered);
  const extra = lines.filter((l) => count(l.product.id) > l.ordered);

  function onCode(code: string) {
    const hit = findByCode(code, lines.map((l) => l.product));
    if (!hit) {
      setMessage({ good: false, text: `${code.trim()} is not on this order. Put it aside and ask the supplier.` });
      return false;
    }
    setCounts((c) => ({ ...c, [hit.product.id]: roundQty((c[hit.product.id] ?? 0) + hit.quantity) }));
    setMessage({ good: true, text: hit.product.name });
    return true;
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
      <div>
        <KeepPage />
        <OfflineLine>No internet. Keep scanning, what you count stays on this device.</OfflineLine>
        {none && old && !asked && (
          <OldDraft
            text="You were already scanning this delivery."
            onContinue={() => setCounts(old)}
            onDrop={() => {
              dropDraft(draft);
              setAsked(true);
            }}
          />
        )}
        <Scanner onCode={onCode} />
        <ScanMessage message={message} />
      </div>
      <form action={action} className="rounded-2xl border border-white/[0.09] p-5 glass light:border-white/80">
        <ul className="divide-y divide-white/[0.06] light:divide-slate-200">
          {lines.map((l) => {
            const n = count(l.product.id);
            const done = n === l.ordered;
            return (
              <li key={l.product.id} className="flex items-center gap-3 py-3">
                <CheckCircle2 className={`h-5 w-5 ${done ? "text-emerald-400 light:text-emerald-600" : "text-slate-700 light:text-slate-300"}`} />
                <div className="min-w-0 flex-1">
                  <p className="break-words font-medium text-slate-50 light:text-slate-900">{l.product.name}</p>
                  <p className={`text-xs ${n > l.ordered ? "text-amber-400 light:text-amber-800" : "text-slate-500"}`}>
                    {formatQty(l.ordered, l.product.unit as Unit)} ordered
                    {n > l.ordered && `, ${formatQty(n - l.ordered, l.product.unit as Unit)} too many`}
                    {n > 0 && n < l.ordered && `, ${formatQty(l.ordered - n, l.product.unit as Unit)} missing`}
                  </p>
                </div>
                <Input
                  name={`got_${l.product.id}`}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step={qtyStep(l.product.unit as Unit)}
                  aria-label={`Received ${l.product.name}`}
                  value={n || ""}
                  placeholder="0"
                  onChange={(e) => setCounts((c) => ({ ...c, [l.product.id]: Number(e.target.value) }))}
                  className="w-24 text-right"
                />
              </li>
            );
          })}
        </ul>
        {!none && short.length > 0 && (
          <label className="mt-4 flex items-start gap-3 text-sm text-slate-300 light:text-slate-700">
            <input type="checkbox" name="reorder" defaultChecked className="mt-0.5 h-4 w-4 accent-cyan-400" />
            Keep what is missing on a new order with this supplier
          </label>
        )}
        {state?.message && (
          <p role="alert" className="mt-3 text-sm text-red-400 light:text-red-700">
            {state.message}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500">{none ? "Scan the goods as you unpack them." : short.length + extra.length === 0 ? "Everything is here." : `${short.length + extra.length} of ${lines.length} products differ from the order.`}</p>
          <Button type="submit" disabled={pending || none}>
            {pending ? "Receiving..." : "Receive these goods"}
          </Button>
        </div>
      </form>
    </div>
  );
}
