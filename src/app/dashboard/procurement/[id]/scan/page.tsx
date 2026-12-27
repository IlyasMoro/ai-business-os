import { notFound, redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { roundQty } from "@/lib/quantity";
import { PageFrame } from "@/components/finance/frame";
import { DeliveryScan, type OrderedLine } from "@/components/scan/delivery-scan";

export const metadata = { title: "Scan a delivery" };

export default async function ScanDeliveryPage({ params }: { params: Promise<{ id: string }> }) {
  const { companyId } = await verifySession();
  const { id } = await params;
  const po = await db.purchaseOrder.findFirst({
    where: { id, companyId, ...(await lockedWhere()) },
    select: { id: true, poNumber: true, status: true, supplier: { select: { name: true } }, items: { select: { quantity: true, product: { select: { id: true, name: true, sku: true, barcode: true, unit: true, trackingMode: true } } } } },
  });
  if (!po) notFound();
  if (po.status !== "ORDERED" || po.items.length === 0 || po.items.some((i) => i.product.trackingMode !== "NONE")) redirect(`/dashboard/procurement/${id}`);
  const lines = new Map<string, OrderedLine>();
  for (const i of po.items) lines.set(i.product.id, { product: i.product, ordered: roundQty((lines.get(i.product.id)?.ordered ?? 0) + i.quantity) });
  return (
    <PageFrame back={{ href: `/dashboard/procurement/${id}`, label: `Back to ${po.poNumber}` }} title={`${po.poNumber}, ${po.supplier.name}`} lead="Scan every piece as you unpack. AIBOS shows what is missing or too much before anything goes into stock.">
      <div className="mt-6">
        <DeliveryScan purchaseOrderId={po.id} lines={[...lines.values()]} />
      </div>
    </PageFrame>
  );
}
