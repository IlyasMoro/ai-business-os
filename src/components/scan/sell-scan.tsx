"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui-dark/button";
import { Label, Select } from "@/components/ui-dark/input";
import { BranchSelect, type BranchPicker } from "@/components/layout/branch-select";
import { createScannedOrder } from "@/lib/actions/scan";
import { formatQty, type Unit } from "@/lib/quantity";
import { formatCurrency } from "@/lib/utils";
import { KeepPage, OfflineLine } from "@/components/offline/app-ready";
import { sendOrKeep } from "@/components/offline/keep-draft";
import { OldDraft } from "@/components/offline/old-draft";
import { Scanner } from "./scanner";
import { useScanList, type ScanProduct } from "./scan-list";
import { ScanMessage, ScanRows } from "./scan-rows";

const sendOrder = sendOrKeep("sell", createScannedOrder);

/** Builds a sales order by scanning. */
export function SellScan({ products, customers, branches }: { products: ScanProduct[]; customers: { id: string; name: string }[]; branches: BranchPicker | null }) {
  const scan = useScanList(products, "sell");
  const [state, action, pending] = useActionState(sendOrder, undefined);
  const total = scan.items.reduce((s, i) => s + (i.quantity || 0) * i.product.unitPrice, 0);
  return (
    <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
      <div>
        <KeepPage />
        <OfflineLine>No internet. Keep scanning, the list stays on this device.</OfflineLine>
        {scan.waiting && <OldDraft text={`${scan.waiting.length} scanned ${scan.waiting.length === 1 ? "product was" : "products were"} not saved yet.`} onContinue={scan.goOn} onDrop={scan.clear} />}
        <Scanner onCode={scan.add} />
        <ScanMessage message={scan.message} />
      </div>
      <form action={action} className="rounded-2xl border border-white/[0.09] p-5 glass light:border-white/80">
        <input type="hidden" name="lines" value={JSON.stringify(scan.items.map((i) => ({ productId: i.product.id, quantity: i.quantity })))} />
        <div className="space-y-4">
          <div>
            <Label htmlFor="customerId">Customer</Label>
            <Select id="customerId" name="customerId" defaultValue="" required>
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
          {branches && <BranchSelect {...branches} />}
        </div>
        {scan.items.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">Scan what the customer takes. Scan the same product again for one more.</p>
        ) : (
          <div className="mt-4">
            <ScanRows items={scan.items} onQuantity={scan.setQuantity} onRemove={scan.remove} note={(i) => `${formatCurrency(i.product.unitPrice)} each, ${formatQty(i.product.stock, i.product.unit as Unit)} in stock`} />
          </div>
        )}
        {state?.message && (
          <p role="alert" className="mt-3 text-sm text-red-400 light:text-red-700">
            {state.message}
          </p>
        )}
        <div className="mt-4 flex items-center justify-between gap-3">
          <p className="text-lg font-semibold tabular-nums text-slate-50 light:text-slate-900">{formatCurrency(total)}</p>
          <Button type="submit" disabled={pending || scan.items.length === 0}>
            {pending ? "Saving..." : "Create order"}
          </Button>
        </div>
      </form>
    </div>
  );
}
