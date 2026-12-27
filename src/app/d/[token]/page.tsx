import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { deliveryMoment } from "@/lib/delivery-pdf";
import { qtyStep } from "@/lib/quantity";
import { AppReady, KeepPage } from "@/components/offline/app-ready";
import { CustomerShell, publicGhostButton } from "@/components/public/customer-shell";
import { CheckCircle2, XCircle } from "@/components/ui/icons";
import { startDelivery } from "./actions";
import { DriverForm } from "./driver-form";

export const metadata: Metadata = { title: "Delivery", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** The delivery on the driver's phone: where to go, what to hand over, and
 * the customer's signature. Opened from a secret link, without prices. */
export default async function DriverPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (token.length < 20) notFound();
  const n = await db.deliveryNote.findUnique({
    where: { publicToken: token },
    include: {
      items: { include: { product: { select: { name: true, sku: true, unit: true } } }, orderBy: { product: { name: "asc" } } },
      order: { select: { orderNumber: true, customer: { select: { name: true, company: true } } } },
      companyRef: { select: { id: true, name: true, logoMimeType: true } },
    },
  });
  if (!n) notFound();
  const { customer } = n.order;
  const closed = n.status === "DELIVERED" || n.status === "FAILED";

  return (
    <CustomerShell width="max-w-lg" company={{ id: n.companyRef.id, name: n.companyRef.name, hasLogo: Boolean(n.companyRef.logoMimeType) }}>
      <AppReady />
      <p className="text-sm text-slate-500">
        {n.noteNumber}, order {n.order.orderNumber}
      </p>
      <h1 className="mt-1 break-words text-2xl font-semibold text-slate-900">{customer.name}</h1>
      {customer.company && customer.company !== customer.name && <p className="text-slate-600">{customer.company}</p>}
      {!closed && (
        <>
          {n.address && <p className="mt-3 whitespace-pre-line text-slate-700">{n.address}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {n.address && (
              <a href={`https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(n.address)}`} target="_blank" rel="noreferrer" className={publicGhostButton}>
                Directions
              </a>
            )}
            {n.phone && (
              <a href={`tel:${n.phone.replace(/[^\d+]/g, "")}`} className={publicGhostButton}>
                Call
              </a>
            )}
          </div>
          {n.note && <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">{n.note}</p>}
        </>
      )}

      {!closed && (
        <>
          <KeepPage />
          <DriverForm key={n.id} token={token} start={n.status === "READY" ? startDelivery.bind(null, token) : undefined} items={n.items.map((i) => ({ id: i.id, name: i.product.name, sku: i.product.sku, quantity: i.quantity, unit: i.product.unit === "KG" ? " kg" : i.product.unit === "L" ? " L" : "", step: String(qtyStep(i.product.unit)) }))} />
        </>
      )}
      {closed && (
        <div className="mt-6 flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
          {n.status === "DELIVERED" ? <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600" /> : <XCircle className="h-6 w-6 shrink-0 text-red-600" />}
          <div className="min-w-0 text-sm text-slate-700">
            <p className="text-base font-semibold text-slate-900">{n.status === "DELIVERED" ? "Delivered" : "Not delivered"}</p>
            {n.signedBy && <p>Signed by {n.signedBy}</p>}
            {n.signedAt && <p>{deliveryMoment(n.signedAt)}</p>}
            {n.remark && <p className="mt-1 break-words">{n.remark}</p>}
          </div>
        </div>
      )}
    </CustomerShell>
  );
}
