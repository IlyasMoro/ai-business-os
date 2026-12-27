import { redirect } from "next/navigation";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { createDeliveryNote } from "@/lib/actions/deliveries";
import { leftToDeliver } from "@/lib/delivery-rules";
import { formatQty, qtyStep } from "@/lib/quantity";
import { PageFrame, Panel } from "@/components/finance/frame";
import { DeliveryForm } from "@/components/sales/delivery-form";

export const metadata = { title: "New delivery note" };

export default async function NewDeliveryPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  const { companyId } = await verifySession();
  const { order: orderId } = await searchParams;
  const order = orderId
    ? await db.order.findFirst({
        where: { id: orderId, companyId, status: { in: ["CONFIRMED", "FULFILLED"] }, ...(await lockedWhere()) },
        select: {
          id: true,
          orderNumber: true,
          customer: { select: { name: true, address: true, phone: true } },
          items: { select: { productId: true, quantity: true, product: { select: { name: true, sku: true, unit: true } } } },
          deliveries: { select: { status: true, items: { select: { productId: true, quantity: true, delivered: true } } } },
        },
      })
    : null;
  if (!order) redirect("/dashboard/sales/deliveries");
  const lines = [...leftToDeliver(order.items, order.deliveries)]
    .filter(([, n]) => n > 0)
    .map(([productId, left]) => {
      const { product } = order.items.find((i) => i.productId === productId)!;
      return { productId, left, name: product.name, sku: product.sku, leftText: formatQty(left, product.unit), step: String(qtyStep(product.unit)) };
    });
  if (lines.length === 0) redirect(`/dashboard/sales/${order.id}`);
  return (
    <PageFrame narrow back={{ href: `/dashboard/sales/${order.id}`, label: `Back to ${order.orderNumber}` }} title="New delivery note" lead={`${order.orderNumber}, ${order.customer.name}`}>
      <Panel>
        <DeliveryForm action={createDeliveryNote.bind(null, order.id)} lines={lines} values={order.customer} />
      </Panel>
    </PageFrame>
  );
}
