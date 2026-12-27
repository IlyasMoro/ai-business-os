"use server";

import { randomBytes } from "crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { verifySession } from "@/lib/dal";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { deliveryNumber, leftToDeliver } from "@/lib/delivery-rules";
import { deliveryNotePdf } from "@/lib/delivery-pdf";
import { sendEmailForCompany } from "@/lib/email-for-company";
import { escapeHtml } from "@/lib/invoice-rules";
import { formatQty, hasEnough, quantityError, roundQty } from "@/lib/quantity";

const LIST = "/dashboard/sales/deliveries";
const text = (f: FormData, k: string, max: number) => String(f.get(k) ?? "").trim().slice(0, max) || null;
const say = (to: string, k: "why" | "sent", v: string): never => redirect(`${to}?${k}=${encodeURIComponent(v)}`);

const details = (f: FormData) => ({ address: text(f, "address", 500), phone: text(f, "phone", 40), driverName: text(f, "driverName", 120), note: text(f, "note", 500) });

export type DeliveryFormState = { message: string } | undefined;

/** A delivery note for a confirmed order, for everything or for a part. */
export async function createDeliveryNote(orderId: string, _state: DeliveryFormState, formData: FormData): Promise<DeliveryFormState> {
  const { companyId } = await verifySession();
  const branch = await lockedWhere();
  const wanted = new Map<string, number>();
  for (const [k, v] of formData.entries()) {
    const n = Number(String(v).replace(",", "."));
    if (!k.startsWith("qty_") || !String(v).trim() || n === 0) continue;
    if (!Number.isFinite(n) || n < 0) return { message: "Enter quantities as numbers." };
    wanted.set(k.slice(4), roundQty(n));
  }
  if (wanted.size === 0) return { message: "Fill in how much goes along of at least one product." };

  const result = await db.$transaction(async (tx): Promise<{ id: string } | { message: string }> => {
    // Two people making a note at once must not send the same goods twice.
    await tx.$queryRaw`SELECT id FROM "Order" WHERE id = ${orderId} AND "companyId" = ${companyId} FOR UPDATE`;
    const order = await tx.order.findFirst({
      where: { id: orderId, companyId, ...branch },
      select: {
        status: true,
        branchId: true,
        customerId: true,
        customer: { select: { address: true } },
        items: { select: { productId: true, quantity: true, product: { select: { name: true, unit: true } } } },
        deliveries: { select: { status: true, items: { select: { productId: true, quantity: true, delivered: true } } } },
      },
    });
    if (!order) return { message: "This order no longer exists." };
    if (order.status !== "CONFIRMED" && order.status !== "FULFILLED") return { message: "Confirm the order first. Then its goods can go out." };
    const left = leftToDeliver(order.items, order.deliveries);
    for (const [productId, quantity] of wanted) {
      const line = order.items.find((i) => i.productId === productId);
      if (!line) return { message: "One of the products is no longer on this order. Load the page again." };
      const problem = quantityError(quantity, line.product.unit);
      if (problem) return { message: `${line.product.name}: ${problem}` };
      const rest = left.get(productId) ?? 0;
      if (!hasEnough(rest, quantity)) return { message: `Only ${formatQty(rest, line.product.unit)} of ${line.product.name} is still to be delivered.` };
    }
    const filled = details(formData);
    const { deliveryNoteSeq } = await tx.company.update({ where: { id: companyId }, data: { deliveryNoteSeq: { increment: 1 } }, select: { deliveryNoteSeq: true } });
    const made = await tx.deliveryNote.create({
      data: {
        ...filled,
        noteNumber: deliveryNumber(deliveryNoteSeq),
        publicToken: randomBytes(24).toString("base64url"),
        orderId,
        companyId,
        branchId: order.branchId,
        items: { create: [...wanted].map(([productId, quantity]) => ({ productId, quantity })) },
      },
      select: { id: true },
    });
    // The next delivery to this customer starts with the same address.
    if (filled.address && !order.customer.address) await tx.customer.update({ where: { id: order.customerId }, data: { address: filled.address } });
    return made;
  });
  if ("message" in result) return result;
  revalidatePath(LIST);
  revalidatePath(`/dashboard/sales/${orderId}`);
  redirect(`${LIST}/${result.id}`);
}

export async function updateDeliveryNote(id: string, formData: FormData) {
  const { companyId } = await verifySession();
  const { count } = await db.deliveryNote.updateMany({ where: { id, companyId, ...(await lockedWhere()), status: { in: ["READY", "ON_ROAD"] } }, data: details(formData) });
  if (count === 0) say(`${LIST}/${id}`, "why", "This note is already closed, so it can't change any more.");
  revalidatePath(LIST);
  redirect(`${LIST}/${id}`);
}

/** Only a note nobody signed can go; a signed one is proof. */
export async function deleteDeliveryNote(id: string) {
  const { companyId } = await verifySession();
  const { count } = await db.deliveryNote.deleteMany({ where: { id, companyId, ...(await lockedWhere()), status: { not: "DELIVERED" } } });
  if (count === 0) say(`${LIST}/${id}`, "why", "The customer signed this note, so it stays as proof.");
  revalidatePath(LIST);
  redirect(LIST);
}

export async function emailDeliveryNote(id: string) {
  const { companyId } = await verifySession();
  const to = `${LIST}/${id}`;
  const pdf = await deliveryNotePdf(companyId, id);
  if (!pdf) redirect(LIST);
  const { customer, orderNumber } = pdf.note.order;
  if (!customer.email) return say(to, "why", `${customer.name} has no email address. Add it on the customer first.`);
  try {
    await sendEmailForCompany(companyId, {
      to: customer.email,
      subject: `Delivery note ${pdf.note.noteNumber} from ${pdf.note.companyRef.name}`,
      html: `<p>Hello ${escapeHtml(customer.name)},</p><p>The delivery note for order ${escapeHtml(orderNumber)} is attached${pdf.note.signedBy ? `, signed by ${escapeHtml(pdf.note.signedBy)}` : ""}.</p><p>Kind regards,<br>${escapeHtml(pdf.note.companyRef.name)}</p>`,
      attachments: [{ filename: pdf.filename, content: Buffer.from(pdf.bytes) }],
    });
  } catch (err) {
    console.error(`[deliveries] email failed for note ${id}:`, err);
    return say(to, "why", "The email could not be sent. Check the email settings under Integrations, or download the PDF and send it yourself.");
  }
  return say(to, "sent", customer.email);
}
