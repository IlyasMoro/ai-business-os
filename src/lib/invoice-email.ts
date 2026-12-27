import "server-only";
import { db } from "@/lib/db";
import { sendEmailForCompany } from "@/lib/email-for-company";
import { generateInvoicePdf } from "@/lib/invoice-pdf";
import { escapeHtml } from "@/lib/invoice-rules";
import { computeInvoiceSubtotal, computeInvoiceTax } from "@/lib/invoicing-math";
import { formatQty } from "@/lib/quantity";
import { formatCurrency, formatDate } from "@/lib/utils";

/** Emails an invoice with its PDF; a draft becomes Sent. Used by the button
 * and by repeat invoices. Callers check access first. */
export async function emailInvoice(companyId: string, invoiceId: string): Promise<"sent" | "no-email" | "failed"> {
  const invoice = await db.invoice.findFirst({
    where: { id: invoiceId, companyId },
    include: {
      customer: { select: { name: true, email: true } },
      branch: { select: { address: true } },
      companyRef: { select: { name: true, logoData: true, logoMimeType: true } },
      lineItems: { include: { product: { select: { unit: true } } } },
    },
  });
  if (!invoice) return "failed";
  if (!invoice.customer.email) return "no-email";

  // Everything typed by people (descriptions, names) is escaped before it
  // goes into the email's HTML.
  const lineItemsHtml = invoice.lineItems
    .map(
      (item) =>
        `<tr><td>${escapeHtml(item.description)}</td><td>${formatQty(item.quantity, item.product?.unit)}</td><td>${formatCurrency(item.unitPrice)}</td><td>${formatCurrency(item.quantity * item.unitPrice)}</td></tr>`
    )
    .join("");
  // Sending a draft makes it Sent, so the attached PDF says so too.
  const pdf = await generateInvoicePdf({
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status === "DRAFT" ? "SENT" : invoice.status,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    taxRate: invoice.taxRate,
    totalAmount: invoice.totalAmount,
    amountPaid: invoice.amountPaid,
    amountCredited: invoice.amountCredited,
    companyName: invoice.companyRef.name,
    companyAddress: invoice.branch?.address,
    customerName: invoice.customer.name,
    customerEmail: invoice.customer.email,
    lineItems: invoice.lineItems.map((l) => ({ ...l, unit: l.product?.unit })),
    logoData: invoice.companyRef.logoData ? new Uint8Array(invoice.companyRef.logoData) : undefined,
    logoMimeType: invoice.companyRef.logoMimeType,
  });

  const subtotal = computeInvoiceSubtotal(invoice.lineItems);
  const taxAmount = computeInvoiceTax(subtotal, invoice.taxRate);
  const totalsHtml =
    invoice.taxRate > 0
      ? `<p>Subtotal: ${formatCurrency(subtotal)}<br/>Tax (${invoice.taxRate}%): ${formatCurrency(taxAmount)}<br/><strong>Total: ${formatCurrency(invoice.totalAmount)}</strong></p>`
      : `<p><strong>Total: ${formatCurrency(invoice.totalAmount)}</strong></p>`;

  try {
    await sendEmailForCompany(companyId, {
      to: invoice.customer.email,
      subject: `Invoice ${invoice.invoiceNumber} from ${invoice.companyRef.name}`,
      html: `<p>Hi ${escapeHtml(invoice.customer.name)},</p><p>Please find invoice ${invoice.invoiceNumber} attached as a PDF and summarised below, due ${formatDate(invoice.dueDate)}.</p><table border="1" cellpadding="6" style="border-collapse:collapse"><tr><th>Description</th><th>Qty</th><th>Unit price</th><th>Amount</th></tr>${lineItemsHtml}</table>${totalsHtml}<p>Thank you.</p>`,
      attachments: [{ filename: `${invoice.invoiceNumber}.pdf`, content: Buffer.from(pdf) }],
    });
  } catch (err) {
    console.error(`[invoicing] send failed for invoice ${invoiceId}:`, err);
    return "failed";
  }

  await db.invoice.update({
    where: { id: invoiceId },
    data: {
      sentAt: new Date(),
      status: invoice.status === "DRAFT" ? "SENT" : invoice.status,
    },
  });
  return "sent";
}
