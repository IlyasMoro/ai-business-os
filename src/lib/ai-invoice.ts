import "server-only";
import { logAudit } from "@/lib/audit";
import { resolveNewRecordBranch } from "@/lib/branches";
import { customerScope } from "@/lib/crm-access";
import { db } from "@/lib/db";
import { takeInvoiceNumber } from "@/lib/invoice-number";
import { computeInvoiceTotal } from "@/lib/invoicing-math";
import { quantityError, roundQty } from "@/lib/quantity";
import { formatCurrency } from "@/lib/utils";
import type { AiInvoice, CreateInvoiceInput } from "@/lib/validation/ai-actions";

/* An invoice asked for in words. What the AI understood is looked up in the
   records here: the product, its price and the company's VAT come from the
   database, never from the AI. What is approved is exactly what is made. */

const DAYS_TO_PAY = 30;

export async function draftAiInvoice(companyId: string, asked: CreateInvoiceInput): Promise<{ invoice: AiInvoice; customer: string } | { error: string }> {
  const customer = await db.customer.findFirst({ where: { id: asked.customerId, companyId, ...(await customerScope()) }, select: { id: true, name: true } });
  if (!customer) return { error: "customerId does not belong to this company. Use find_customer first." };

  const lines: AiInvoice["lines"] = [];
  for (const line of asked.lines) {
    const select = { id: true, name: true, sku: true, unit: true, unitPrice: true } as const;
    let product = null;
    const wanted = line.product?.trim();
    if (wanted) {
      const exact = await db.product.findMany({ where: { companyId, OR: [{ id: wanted }, { sku: { equals: wanted, mode: "insensitive" } }, { name: { equals: wanted, mode: "insensitive" } }] }, select, take: 2 });
      const found = exact.length === 1 ? exact : await db.product.findMany({ where: { companyId, name: { contains: wanted, mode: "insensitive" } }, select, take: 6, orderBy: { name: "asc" } });
      if (found.length > 1) return { error: `Several products match "${wanted}": ${found.map((p) => `${p.name} (${p.sku}, ${formatCurrency(p.unitPrice)})`).join("; ")}. Ask the person which one. Nothing was prepared.` };
      if (found.length === 0) return { error: `No product matches "${wanted}". Say so and ask for the right product, or whether to bill it as a service with a price. Nothing was prepared.` };
      product = found[0];
    }
    const description = product?.name ?? line.description?.trim();
    if (!description) return { error: "Each line needs a product, or a description. Ask what the invoice is for." };
    const unitPrice = line.unitPrice ?? product?.unitPrice;
    if (unitPrice === undefined || unitPrice === null) return { error: `"${description}" is not a product, so it needs a price. Ask for the price before VAT.` };
    const quantity = roundQty(line.quantity);
    const bad = product && quantityError(quantity, product.unit);
    if (bad) return { error: `${product!.name}: ${bad}` };
    lines.push({ productId: product?.id ?? null, description, unit: product?.unit ?? null, quantity, unitPrice, usualPrice: product && product.unitPrice !== unitPrice ? product.unitPrice : null });
  }

  const company = await db.company.findUnique({ where: { id: companyId }, select: { defaultTaxRate: true } });
  const taxRate = company?.defaultTaxRate ?? 0;
  const dueDate = asked.dueDate ?? new Date(Date.now() + DAYS_TO_PAY * 86_400_000).toISOString().slice(0, 10);
  if (Number.isNaN(Date.parse(dueDate))) return { error: "Invalid dueDate." };
  return { customer: customer.name, invoice: { customerId: customer.id, dueDate, taxRate, total: computeInvoiceTotal(lines, taxRate), lines } };
}

/** Makes the approved invoice as a draft, with all its lines in one go. */
export async function createAiInvoice(companyId: string, userId: string, i: AiInvoice): Promise<{ result: { invoiceId: string; invoiceNumber: string } } | { error: string }> {
  const customer = await db.customer.findUnique({ where: { id: i.customerId, companyId }, select: { id: true } });
  if (!customer) return { error: "The customer no longer exists." };
  const ids = [...new Set(i.lines.flatMap((l) => l.productId ?? []))];
  if ((await db.product.count({ where: { companyId, id: { in: ids } } })) !== ids.length) return { error: "A product on this invoice no longer exists." };

  const invoiceNumber = await takeInvoiceNumber(db, companyId);
  const invoice = await db.invoice.create({
    data: {
      invoiceNumber,
      customerId: customer.id,
      companyId,
      branchId: await resolveNewRecordBranch(),
      dueDate: new Date(i.dueDate),
      taxRate: i.taxRate,
      totalAmount: computeInvoiceTotal(i.lines, i.taxRate),
      lineItems: { create: i.lines.map((l) => ({ description: l.description, quantity: l.quantity, unitPrice: l.unitPrice, productId: l.productId })) },
    },
    select: { id: true },
  });
  await logAudit(companyId, userId, "invoice.created_by_assistant", "Invoice", invoice.id, { invoiceNumber });
  return { result: { invoiceId: invoice.id, invoiceNumber } };
}
