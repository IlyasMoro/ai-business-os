import { formatCurrencyPlain, formatDate } from "@/lib/utils";
import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { computeInvoiceSubtotal, computeInvoiceTax } from "@/lib/invoicing-math";
import { drawable, wrapText } from "@/lib/pdf-text";
import { formatQty, type Unit } from "@/lib/quantity";

type InvoicePdfData = {
  invoiceNumber: string;
  status: string;
  issueDate: Date;
  /** The second date: due (invoice), valid until (quote), expected
   * (purchase order). Left out on an order confirmation. */
  dueDate?: Date | null;
  taxRate: number;
  totalAmount: number;
  amountPaid?: number;
  amountCredited?: number;
  companyName: string;
  /** The branch's address, under the company name. */
  companyAddress?: string | null;
  customerName: string;
  customerEmail: string | null;
  /** unit: shown after the quantity for weighed products (1.35 kg). */
  lineItems: { description: string; quantity: number; unitPrice: number; unit?: Unit | null }[];
  logoData?: Uint8Array;
  logoMimeType?: string | null;
  /** The same layout for quotes, purchase orders (to the supplier) and
   * order confirmations (to the customer): its own heading, who it's for,
   * and which second date it shows. */
  kind?: "Invoice" | "Quote" | "Purchase order" | "Order";
  notes?: string | null;
};

const PAGE: [number, number] = [595, 842]; // A4
const LEFT = 50;
const RIGHT = 545;
const TOP = 792;
/** Nothing is drawn below this; the page number sits under it. */
const BOTTOM = 64;
/** Right edges of the number columns. */
const COL = { qty: 370, price: 460, amount: RIGHT };

export async function generateInvoicePdf(invoice: InvoicePdfData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const black = rgb(0.1, 0.1, 0.1);
  const gray = rgb(0.45, 0.45, 0.45);

  let page = doc.addPage(PAGE);
  let y = TOP;

  function text(content: string, x: number, size: number, useFont = font, color = black) {
    page.drawText(drawable(useFont, content), { x, y, size, font: useFont, color });
  }
  function textRight(content: string, right: number, size: number, useFont = font, color = black) {
    const shown = drawable(useFont, content);
    page.drawText(shown, { x: right - useFont.widthOfTextAtSize(shown, size), y, size, font: useFont, color });
  }
  function rule(from: number) {
    page.drawLine({ start: { x: from, y }, end: { x: RIGHT, y }, thickness: 0.5, color: gray });
  }

  const kind = invoice.kind ?? "Invoice";
  const heading = `${kind} ${invoice.invoiceNumber}`;

  /** Starts a new page when less than `height` is left on this one. */
  function room(height: number, columns = false) {
    if (y - height >= BOTTOM) return;
    page = doc.addPage(PAGE);
    y = TOP;
    text(`${heading}, continued`, LEFT, 10, font, gray);
    y -= 28;
    if (columns) columnTitles();
  }
  function columnTitles() {
    text("Description", LEFT, 10, bold);
    textRight("Qty", COL.qty, 10, bold);
    textRight("Unit price", COL.price, 10, bold);
    textRight("Amount", COL.amount, 10, bold);
    y -= 8;
    rule(LEFT);
    y -= 16;
  }

  if (invoice.logoData && invoice.logoMimeType) {
    const image =
      invoice.logoMimeType === "image/png"
        ? await doc.embedPng(invoice.logoData)
        : await doc.embedJpg(invoice.logoData);
    const scale = Math.min(36 / image.height, 140 / image.width);
    const height = image.height * scale;
    page.drawImage(image, { x: LEFT, y: y - height + 8, width: image.width * scale, height });
    y -= height + 14;
  }

  // Right aligned, and smaller when long ("Purchase order PO0012").
  let headingSize = 20;
  while (headingSize > 12 && bold.widthOfTextAtSize(drawable(bold, heading), headingSize) > 250) headingSize -= 1;
  textRight(heading, RIGHT, headingSize, bold);
  // The company name keeps clear of the heading, on more lines when long.
  const nameWidth = RIGHT - LEFT - bold.widthOfTextAtSize(drawable(bold, heading), headingSize) - 24;
  const nameSize = bold.widthOfTextAtSize(drawable(bold, invoice.companyName), 20) > nameWidth ? 15 : 20;
  const nameLines = wrapText(bold, invoice.companyName, nameSize, nameWidth);
  const top = y;
  for (const line of nameLines) {
    text(line, LEFT, nameSize, bold);
    y -= nameSize + 4;
  }
  if (invoice.companyAddress) {
    y += nameSize + 4 - 15;
    for (const line of wrapText(font, invoice.companyAddress, 10, 260)) {
      text(line, LEFT, 10, font, gray);
      y -= 13;
    }
  }
  const afterName = y;
  y = top - 20;
  textRight(`Status: ${invoice.status}`, RIGHT, 10, font, gray);
  y = Math.min(afterName, y) - 36;

  const forLabel = { Invoice: "Bill to:", Quote: "Quote for:", "Purchase order": "Supplier:", Order: "Customer:" }[kind];
  const secondDateLabel = { Invoice: "Due date", Quote: "Valid until", "Purchase order": "Expected", Order: null }[kind];
  text(forLabel, LEFT, 10, bold);
  y -= 15;
  for (const line of wrapText(font, invoice.customerName, 11, RIGHT - LEFT)) {
    text(line, LEFT, 11);
    y -= 14;
  }
  if (invoice.customerEmail) {
    text(invoice.customerEmail, LEFT, 10, font, gray);
    y -= 14;
  }

  y -= 10;
  text(`${kind === "Order" ? "Order date" : "Issue date"}: ${formatDate(invoice.issueDate)}`, LEFT, 10, font, gray);
  if (secondDateLabel && invoice.dueDate) text(`${secondDateLabel}: ${formatDate(invoice.dueDate)}`, 300, 10, font, gray);
  y -= 30;

  columnTitles();
  for (const item of invoice.lineItems) {
    const lines = wrapText(font, item.description, 10, 265);
    // A very long description may itself run over; otherwise a line stays whole.
    room(Math.min(lines.length, 20) * 13, true);
    textRight(formatQty(item.quantity, item.unit), COL.qty, 10);
    textRight(formatCurrencyPlain(item.unitPrice), COL.price, 10);
    textRight(formatCurrencyPlain(item.quantity * item.unitPrice), COL.amount, 10);
    for (const line of lines) {
      room(0, true);
      text(line, LEFT, 10);
      y -= 13;
    }
    y -= 6;
  }

  const subtotal = computeInvoiceSubtotal(invoice.lineItems);
  const taxAmount = computeInvoiceTax(subtotal, invoice.taxRate);
  const paid = invoice.amountPaid ?? 0;
  const credited = invoice.amountCredited ?? 0;

  function amountRow(label: string, amount: string, strong = false) {
    if (strong) {
      text(label, 380, 12, bold);
      textRight(amount, COL.amount, 12, bold);
    } else {
      text(label, 380, 10, font, gray);
      textRight(amount, COL.amount, 10, font, gray);
    }
    y -= strong ? 20 : 16;
  }

  // The totals stay together on one page.
  room(130);
  y -= 4;
  rule(380);
  y -= 18;
  if (invoice.taxRate > 0) {
    amountRow("Subtotal", formatCurrencyPlain(subtotal));
    amountRow(`Tax (${invoice.taxRate}%)`, formatCurrencyPlain(taxAmount));
    y -= 4;
  }
  amountRow("Total", formatCurrencyPlain(invoice.totalAmount), true);
  // Part payments and credit notes, then what's left to pay.
  if (paid > 0) amountRow("Paid", `-${formatCurrencyPlain(paid)}`);
  if (credited > 0) amountRow("Credited", `-${formatCurrencyPlain(credited)}`);
  if (paid > 0 || credited > 0) {
    y -= 2;
    amountRow("Balance due", formatCurrencyPlain(Math.max(0, invoice.totalAmount - paid - credited)), true);
  }

  if (invoice.notes) {
    y -= 16;
    room(44);
    text("Notes", LEFT, 10, bold);
    y -= 15;
    for (const line of wrapText(font, invoice.notes, 10, RIGHT - LEFT)) {
      room(0);
      text(line, LEFT, 10, font, gray);
      y -= 14;
    }
  }

  const pages = doc.getPages();
  if (pages.length > 1) {
    y = 36;
    pages.forEach((p, i) => {
      page = p;
      textRight(`Page ${i + 1} of ${pages.length}`, RIGHT, 9, font, gray);
    });
  }

  return doc.save();
}
