import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { Input, Label, Textarea } from "@/components/ui-dark/input";
import { SubmitButton } from "@/components/ui-dark/submit-button";
import { Badge } from "@/components/ui-dark/badge";
import { ErrorBanner } from "@/components/ui/error-banner";
import { receivePurchaseOrder } from "@/lib/actions/lots";
import { BackButton } from "@/components/ui-dark/back-button";
import { formatQty } from "@/lib/quantity";

export const metadata = { title: "Receive delivery" };

export default async function ReceivePurchaseOrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; why?: string }>;
}) {
  const { id } = await params;
  const { error, why } = await searchParams;
  const session = await verifySession();

  const po = await db.purchaseOrder.findUnique({
    where: { id, companyId: session.companyId, ...(await lockedWhere()) },
    include: {
      supplier: { select: { name: true } },
      items: { include: { product: { select: { name: true, sku: true, trackingMode: true, tracksExpiry: true, unit: true } } } },
    },
  });
  if (!po) notFound();
  if (po.status === "RECEIVED" || po.status === "CANCELLED") redirect(`/dashboard/procurement/${po.id}`);

  const card = "rounded-2xl border border-white/[0.09] light:border-white/80 glass p-5";

  return (
    <div className="-m-4 min-h-[calc(100%+2rem)] p-4 sm:-m-6 sm:p-6">
      <div className="mx-auto max-w-6xl">
        <BackButton href={`/dashboard/procurement/${po.id}`} label="Back to purchase order" />
        <h1 className="text-2xl font-semibold text-slate-50 light:text-slate-900">Receive {po.poNumber}</h1>
        <p className="mt-1 text-slate-400 light:text-slate-500">
          From {po.supplier.name}. Stock for every line goes up; tracked lines also need their lot number or serials.
        </p>

        <div className="mt-4 space-y-3">
          <ErrorBanner code={error} />
          {why && <p className="rounded-md border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400 light:text-red-700">{why}</p>}
        </div>

        <form action={receivePurchaseOrder.bind(null, po.id)} className="mt-4 space-y-4">
          {po.items.map((item) => {
            const p = item.product;
            return (
              <div key={item.id} className={card}>
                <div className="flex items-center justify-between gap-3">
                  <p className="font-semibold text-slate-50 light:text-slate-900">
                    {p.name} <span className="tabular-nums text-xs text-slate-500">{p.sku}</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <span className="text-sm tabular-nums text-slate-300">× {formatQty(item.quantity, item.product.unit)}</span>
                    <Badge tone={p.trackingMode === "NONE" ? "slate" : p.trackingMode === "LOT" ? "blue" : "purple"}>
                      {p.trackingMode === "NONE" ? "Not tracked" : p.trackingMode === "LOT" ? "Lot" : "Serial"}
                    </Badge>
                  </div>
                </div>
                {p.trackingMode !== "NONE" && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    {p.trackingMode === "LOT" ? (
                      <div>
                        <Label htmlFor={`lot_${item.id}`}>Lot number</Label>
                        <Input id={`lot_${item.id}`} name={`lot_${item.id}`} required maxLength={60} className="tabular-nums" />
                      </div>
                    ) : (
                      <div className="sm:col-span-2">
                        <Label htmlFor={`serials_${item.id}`}>Serial numbers, one per unit ({item.quantity})</Label>
                        <Textarea id={`serials_${item.id}`} name={`serials_${item.id}`} rows={Math.min(8, item.quantity + 1)} required className="tabular-nums text-xs" />
                      </div>
                    )}
                    {p.tracksExpiry && (
                      <div>
                        <Label htmlFor={`expiry_${item.id}`}>Expiry date</Label>
                        <Input id={`expiry_${item.id}`} name={`expiry_${item.id}`} type="date" required />
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
          <SubmitButton pendingText="Receiving...">Receive into stock</SubmitButton>
        </form>

      </div>
    </div>
  );
}
