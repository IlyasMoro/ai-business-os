"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Button, buttonStyles } from "@/components/ui-dark/button";
import { Input, Label, Select } from "@/components/ui-dark/input";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { submitStockCount } from "@/lib/actions/product-import";
import { linkBarcode } from "@/lib/actions/scan";
import { formatQty, type Unit } from "@/lib/quantity";
import { formatCurrency } from "@/lib/utils";
import { KeepPage, OfflineLine, useOnline } from "@/components/offline/app-ready";
import { sendOrKeep } from "@/components/offline/keep-draft";
import { OldDraft } from "@/components/offline/old-draft";
import { Scanner } from "./scanner";
import { useScanList, type ScanProduct } from "./scan-list";
import { ScanMessage, ScanRows } from "./scan-rows";

/** Look a product up, or count a shelf by scanning every piece. */
export function StockScan({ products, branch, canCount }: { products: ScanProduct[]; branch: { id: string; name: string }; canCount: boolean }) {
  const [mode, setMode] = useState<"look" | "count">("look");
  const [list, setList] = useState(products);
  const [pick, setPick] = useState("");
  const [saving, startSaving] = useTransition();
  const scan = useScanList(list, mode === "count" ? `count:${branch.id}` : "look");
  const online = useOnline();
  async function saveCount(data: FormData) {
    const send = sendOrKeep<{ message: string } | undefined>(`count:${branch.id}`, async (_state, f) => {
      await submitStockCount(f);
      return undefined;
    });
    const told = await send(undefined, data);
    if (told) scan.setMessage({ good: false, text: told.message });
  }
  const found = scan.items[0]?.product;
  const unknown = scan.message?.unknown;

  function link() {
    if (!unknown || !pick) return;
    startSaving(async () => {
      const problem = await linkBarcode(pick, unknown);
      if (problem) return scan.setMessage({ good: false, text: problem, unknown });
      const product = { ...list.find((p) => p.id === pick)!, barcode: unknown };
      setList((l) => l.map((p) => (p.id === pick ? product : p)));
      setPick("");
      scan.addProduct(product);
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2 [&>*]:min-w-0">
      <div>
        <KeepPage />
        <OfflineLine>No internet. {mode === "count" ? "Keep counting, the count stays on this device." : "Prices and stock are from when this page was last opened."}</OfflineLine>
        {mode === "count" && scan.waiting && <OldDraft text={`A count of ${scan.waiting.length} ${scan.waiting.length === 1 ? "product" : "products"} was not saved yet.`} onContinue={scan.goOn} onDrop={scan.clear} />}
        {canCount && (
          <div className="mb-4 flex gap-1" role="group" aria-label="What to do">
            {(["look", "count"] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => {
                  if (m === mode) return;
                  // A count in progress stays kept; it is offered again on the way back.
                  scan.leave();
                  setMode(m);
                  scan.setMessage(null);
                }}
                className={`rounded-full px-3 py-1 text-sm transition-colors ${mode === m ? "bg-cyan-400 font-semibold text-[#0a1428]" : "text-slate-400 hover:bg-white/5 hover:text-slate-100 light:text-slate-600 light:hover:bg-slate-100"}`}
              >
                {m === "look" ? "Look up" : "Count stock"}
              </button>
            ))}
          </div>
        )}
        <Scanner onCode={scan.add} />
        <ScanMessage message={scan.message}>
          {unknown && (
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <div className="min-w-0 flex-1 basis-48">
                <Label htmlFor="pick">Give this code to</Label>
                <Select id="pick" value={pick} onChange={(e) => setPick(e.target.value)}>
                  <option value="">Choose a product</option>
                  {list
                    .filter((p) => !p.barcode)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.sku})
                      </option>
                    ))}
                </Select>
              </div>
              <Button type="button" onClick={link} disabled={!pick || saving}>
                {saving ? "Saving..." : "Save"}
              </Button>
              <Link href={`/dashboard/inventory/new?barcode=${encodeURIComponent(unknown)}`} className={buttonStyles("ghost")}>
                New product
              </Link>
            </div>
          )}
        </ScanMessage>
      </div>

      <div className="rounded-2xl border border-white/[0.09] p-5 glass light:border-white/80">
        {mode === "look" ? (
          found ? (
            <div>
              <h2 className="break-words text-xl font-semibold text-slate-50 light:text-slate-900">{found.name}</h2>
              <p className="text-sm tabular-nums text-slate-500">
                {found.sku}
                {found.barcode && `, ${found.barcode}`}
              </p>
              <dl className="mt-5 grid grid-cols-2 gap-4">
                <div>
                  <dt className="text-sm text-slate-500">Price</dt>
                  <dd className="text-2xl font-semibold tabular-nums text-slate-50 light:text-slate-900">{formatCurrency(found.unitPrice)}</dd>
                </div>
                <div>
                  <dt className="text-sm text-slate-500">In stock, {branch.name}</dt>
                  <dd className="text-2xl font-semibold tabular-nums text-slate-50 light:text-slate-900">{formatQty(found.stock, found.unit as Unit)}</dd>
                </div>
              </dl>
              <Link href={`/dashboard/inventory/${found.id}`} className={buttonStyles("secondary", "md", "mt-5")}>
                Open product
              </Link>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-slate-500">Scan a product to see its price and stock.</p>
          )
        ) : scan.items.length === 0 ? (
          <p className="py-10 text-center text-sm text-slate-500">Scan every piece on the shelf, or scan one and type how many there are. Only what you scan is counted; everything else stays as it is.</p>
        ) : (
          <form action={saveCount}>
            <input type="hidden" name="branchId" value={branch.id} />
            {scan.items.map((i) => (
              <Input key={i.product.id} type="hidden" name={`count_${i.product.id}`} value={Number.isNaN(i.quantity) ? "" : i.quantity} />
            ))}
            <ScanRows items={scan.items} onQuantity={scan.setQuantity} onRemove={scan.remove} note={(i) => `The system says ${formatQty(i.product.stock, i.product.unit as Unit)}`} />
            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                {scan.items.length} {scan.items.length === 1 ? "product" : "products"} at {branch.name}
              </p>
              {online ? <SubmitButton pendingText="Saving...">Save count</SubmitButton> : <span className="text-right text-xs text-amber-400 light:text-amber-800">Save when you are back online</span>}
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
