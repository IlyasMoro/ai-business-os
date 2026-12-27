"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { lockedWhere, resolveNewRecordBranch } from "@/lib/branches";
import { receiptNeedsSecondPerson } from "@/lib/fraud-guard";
import { cleanBarcode } from "@/lib/barcode";
import { markCustomerActive } from "@/lib/crm-auto";
import { updatePurchaseOrderStatus } from "@/lib/actions/procurement";
import { takeOrderNumber, takePurchaseOrderNumber } from "@/lib/order-number";
import { computePurchaseOrderTotal } from "@/lib/procurement-math";
import { quantityError, roundQty } from "@/lib/quantity";

/** Gives a product the code that was scanned. Returns why it can't, or null. */
export async function linkBarcode(productId: string, raw: string): Promise<string | null> {
  const { companyId } = await verifySession();
  const barcode = cleanBarcode(String(raw));
  if (!barcode) return "Scan the code again.";
  const taken = await db.product.findFirst({ where: { companyId, barcode, id: { not: productId } }, select: { name: true } });
  if (taken) return `This code belongs to ${taken.name}.`;
  const { count } = await db.product.updateMany({ where: { id: productId, companyId }, data: { barcode } });
  if (count === 0) return "This product is gone.";
  revalidatePath("/dashboard/inventory");
  return null;
}

export type ScanState = { message: string } | undefined;

/** A pending order from what was scanned, at today's prices. */
export async function createScannedOrder(_state: ScanState, formData: FormData): Promise<ScanState> {
  const { companyId } = await verifySession();
  const customer = await db.customer.findFirst({ where: { id: String(formData.get("customerId") ?? ""), companyId }, select: { id: true } });
  if (!customer) return { message: "Choose the customer." };
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("lines") ?? "[]"));
  } catch {
    raw = [];
  }
  const wanted = new Map<string, number>();
  for (const l of Array.isArray(raw) ? raw.slice(0, 500) : []) {
    const q = Number(l?.quantity);
    if (typeof l?.productId === "string" && q > 0) wanted.set(l.productId, roundQty((wanted.get(l.productId) ?? 0) + q));
  }
  const products = await db.product.findMany({ where: { companyId, id: { in: [...wanted.keys()] } }, select: { id: true, name: true, unit: true, unitPrice: true } });
  if (products.length === 0) return { message: "Scan at least one product, with a quantity above zero." };
  for (const p of products) {
    const wrong = quantityError(wanted.get(p.id)!, p.unit);
    if (wrong) return { message: `${p.name}: ${wrong}` };
  }
  const branchId = await resolveNewRecordBranch(formData);
  const totalAmount = Math.round(products.reduce((s, p) => s + wanted.get(p.id)! * p.unitPrice, 0) * 100) / 100;
  const order = await db.$transaction(async (tx) =>
    tx.order.create({
      data: { orderNumber: await takeOrderNumber(tx, companyId), customerId: customer.id, companyId, branchId, totalAmount, items: { create: products.map((p) => ({ productId: p.id, quantity: wanted.get(p.id)!, unitPrice: p.unitPrice })) } },
      select: { id: true },
    })
  );
  await markCustomerActive(customer.id);
  revalidatePath("/dashboard/sales");
  redirect(`/dashboard/sales/${order.id}`);
}

/** Receives a purchase order with the quantities that really came. What is
 * missing can go onto a new order, so the supplier still owes it. */
export async function receiveScanned(purchaseOrderId: string, _state: ScanState, formData: FormData): Promise<ScanState> {
  const session = await verifySession();
  const { companyId } = session;
  const po = await db.purchaseOrder.findFirst({
    where: { id: purchaseOrderId, companyId, ...(await lockedWhere()) },
    select: { id: true, status: true, totalAmount: true, poNumber: true, supplierId: true, branchId: true, items: { select: { id: true, productId: true, quantity: true, unitCost: true, product: { select: { name: true, unit: true, trackingMode: true } } } } },
  });
  if (!po) return { message: "This purchase order is gone." };
  if (po.status !== "ORDERED") return { message: "Only an order that was placed can be received." };
  if (po.items.some((i) => i.product.trackingMode !== "NONE")) return { message: "This order has products with lots or serial numbers. Receive it with lots on the order itself." };

  const second = await receiptNeedsSecondPerson(companyId, po, session.userId);
  if (second) return { message: second };

  const left = new Map<string, number>();
  for (const i of po.items) {
    if (left.has(i.productId)) continue;
    const got = Number(formData.get(`got_${i.productId}`) || 0);
    const wrong = got < 0 ? "Enter a quantity." : quantityError(got, i.product.unit);
    if (wrong) return { message: `${i.product.name}: ${wrong}` };
    left.set(i.productId, got);
  }
  if ([...left.values()].every((n) => n === 0)) return { message: "Nothing was scanned yet." };

  // The same product can be on more than one line: fill them in order, and
  // anything extra goes on the last one.
  const lines = po.items.map((i, at) => {
    const last = !po.items.slice(at + 1).some((x) => x.productId === i.productId);
    const have = left.get(i.productId)!;
    const take = last ? have : Math.min(have, i.quantity);
    left.set(i.productId, roundQty(have - take));
    return { ...i, take };
  });
  const changed = lines.filter((l) => l.take !== l.quantity);
  const missing = lines.filter((l) => l.take < l.quantity).map((l) => ({ productId: l.productId, quantity: roundQty(l.quantity - l.take), unitCost: l.unitCost }));

  if (changed.length > 0) {
    await db.$transaction(async (tx) => {
      const still = await tx.purchaseOrder.updateMany({ where: { id: purchaseOrderId, status: "ORDERED" }, data: { totalAmount: computePurchaseOrderTotal(lines.map((l) => ({ quantity: l.take, unitCost: l.unitCost }))) } });
      if (still.count !== 1) return;
      for (const l of changed) {
        if (l.take === 0) await tx.purchaseOrderItem.delete({ where: { id: l.id } });
        else await tx.purchaseOrderItem.update({ where: { id: l.id }, data: { quantity: l.take } });
      }
      if (missing.length > 0 && formData.get("reorder") === "on") {
        await tx.purchaseOrder.create({ data: { poNumber: await takePurchaseOrderNumber(tx, companyId), companyId, supplierId: po.supplierId, branchId: po.branchId, status: "ORDERED", totalAmount: computePurchaseOrderTotal(missing), items: { create: missing } } });
      }
    });
    await logAudit(companyId, session.userId, "purchase_order.received_different", "PurchaseOrder", purchaseOrderId, { order: po.poNumber, products: changed.map((c) => `${c.product.name}: ${c.quantity} ordered, ${c.take} received`).join("; ").slice(0, 900) });
  }
  const status = new FormData();
  status.set("status", "RECEIVED");
  await updatePurchaseOrderStatus(purchaseOrderId, status);
  redirect(`/dashboard/procurement/${purchaseOrderId}`);
}
