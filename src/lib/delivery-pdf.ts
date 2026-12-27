import "server-only";
import { db } from "@/lib/db";
import { lockedWhere } from "@/lib/branches";
import { pdfSheet } from "@/lib/pdf-sheet";
import { formatQty } from "@/lib/quantity";
import { APP_TIME_ZONE, formatDate } from "@/lib/utils";

export const deliveryMoment = (d: Date) => `${formatDate(d)}, ${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: APP_TIME_ZONE })}`;

/** The delivery note to print: with lines to sign on, or with the signature
 * from the driver's phone. No prices on it, the driver doesn't need them. */
export async function deliveryNotePdf(companyId: string, noteId: string) {
  const n = await db.deliveryNote.findFirst({
    where: { id: noteId, companyId, ...(await lockedWhere()) },
    include: {
      items: { include: { product: { select: { name: true, sku: true, unit: true } } }, orderBy: { product: { name: "asc" } } },
      order: { select: { orderNumber: true, customerPoNumber: true, customer: { select: { id: true, name: true, company: true, email: true } } } },
      branch: { select: { address: true } },
      companyRef: { select: { name: true, logoData: true, logoMimeType: true, branches: { where: { isMain: true }, select: { address: true }, take: 1 } } },
    },
  });
  if (!n) return null;
  const c = n.companyRef;
  const pdf = await pdfSheet({ name: c.name, address: n.branch?.address || c.branches[0]?.address, logoData: c.logoData ? new Uint8Array(c.logoData) : null, logoMimeType: c.logoMimeType }, "Delivery note", `${n.noteNumber}, ${formatDate(n.createdAt)}`);
  const { customer } = n.order;
  pdf.facts([
    ["Deliver to", customer.company && customer.company !== customer.name ? `${customer.name}, ${customer.company}` : customer.name],
    ["Order", n.order.customerPoNumber ? `${n.order.orderNumber} (your ${n.order.customerPoNumber})` : n.order.orderNumber],
    ["Address", n.address ?? ""],
    ["Phone", n.phone ?? ""],
    ...(n.driverName ? ([["Driver", n.driverName]] as [string, string][]) : []),
    ...(n.note ? ([["Note", n.note]] as [string, string][]) : []),
  ]);
  pdf.gap(10);
  const signed = n.status === "DELIVERED";
  pdf.table([
    { title: "Product", width: 265 },
    { title: "Code", width: 90 },
    { title: "Sent", width: 70, right: true },
    { title: "Received", width: 70, right: true },
  ]);
  for (const i of n.items) pdf.row([i.product.name, i.product.sku, formatQty(i.quantity, i.product.unit), signed ? formatQty(i.delivered ?? i.quantity, i.product.unit) : "______"]);
  pdf.endTable();
  pdf.gap(24);
  if (signed) {
    pdf.room(150);
    pdf.text("Received by", { bold: true });
    if (n.signature) {
      // A picture that can't be read never keeps the note from printing.
      try {
        pdf.image(await pdf.doc.embedPng(new Uint8Array(n.signature)), 70, n.signedBy ?? "");
      } catch {
        pdf.text(n.signedBy ?? "");
      }
    }
    if (n.signedAt) pdf.text(`Signed on ${deliveryMoment(n.signedAt)}${n.signedDevice ? `, ${n.signedDevice}` : ""}`, { small: true, gray: true });
    if (n.remark) {
      pdf.gap(6);
      pdf.text(`Remark: ${n.remark}`);
    }
  } else if (n.status === "FAILED") {
    pdf.text("Not delivered", { bold: true });
    pdf.text(n.remark ?? "");
  } else {
    pdf.room(110);
    pdf.text("Received in good order. Please check before you sign.", { gray: true });
    pdf.gap(26);
    pdf.text("Name    ________________________________");
    pdf.gap(16);
    pdf.text("Signature    ________________________________        Date    __________________");
  }
  return { bytes: await pdf.save(), filename: `${n.noteNumber}.pdf`, note: n };
}
