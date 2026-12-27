import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { buildLedger, type AccountKey, type LedgerInput } from "@/lib/ledger";
import { employerParts, payParts } from "@/lib/sars";
import { formatDate } from "@/lib/utils";

/** The whole company's books in double entry, from its records. */
export const loadLedger = cache(async (companyId: string) => {
  const own = { where: { companyId } };
  const [opening, categories, transactions, invoices, customers, payments, creditNotes, bills, billPayments, runs, sars, movements, moved, changes, products, employer] = await Promise.all([
    db.openingBalances.findUnique({ where: { companyId } }),
    db.categoryAccount.findMany(own),
    db.transaction.findMany({ ...own, select: { id: true, type: true, category: true, amount: true, date: true, description: true, invoiceId: true, purchaseOrderId: true } }),
    db.invoice.findMany({ ...own, select: { id: true, invoiceNumber: true, issueDate: true, status: true, totalAmount: true, taxRate: true, customerId: true } }),
    db.customer.findMany({ ...own, select: { id: true, name: true } }),
    db.invoicePayment.findMany({ ...own, select: { invoiceId: true, amount: true, paidAt: true, transactionId: true } }),
    db.creditNote.findMany({ ...own, select: { invoiceId: true, creditNumber: true, amount: true, createdAt: true } }),
    db.supplierBill.findMany({ ...own, select: { id: true, billNumber: true, issueDate: true, totalAmount: true, taxAmount: true, category: true, transactionId: true, purchaseOrderId: true, supplier: { select: { name: true } } } }),
    db.billPayment.findMany({ ...own, select: { billId: true, amount: true, paidAt: true } }),
    db.payrollRun.findMany({ where: { companyId, status: "PAID" }, select: { id: true, periodStart: true, periodEnd: true, processedAt: true, items: { select: { grossPay: true, deductions: true, netPay: true, paye: true, uif: true } } } }),
    db.sarsPayment.findMany(own),
    // A busy shop moves stock hundreds of times a day; the books need a line a day.
    db.$queryRaw<{ kind: string; date: Date; value: number; products: number; productId: string }[]>`
      SELECT m."kind"::text AS "kind", max(m."createdAt") AS "date", sum(m."delta" * coalesce(m."unitCost", p."cost"))::float8 AS "value", count(DISTINCT m."productId")::int AS "products", min(m."productId") AS "productId"
      FROM "StockMovement" m JOIN "Product" p ON p."id" = m."productId" WHERE m."companyId" = ${companyId} GROUP BY m."kind", date_trunc('day', m."createdAt")`,
    db.$queryRaw<{ productId: string; value: number }[]>`
      SELECT m."productId", sum(m."delta" * coalesce(m."unitCost", p."cost"))::float8 AS "value"
      FROM "StockMovement" m JOIN "Product" p ON p."id" = m."productId" WHERE m."companyId" = ${companyId} GROUP BY m."productId"`,
    db.stockValueChange.findMany(own),
    db.product.findMany({ ...own, select: { id: true, name: true, createdAt: true, stockQty: true, cost: true } }),
    db.employerTaxInfo.findUnique({ where: { companyId }, select: { paysSdl: true } }),
  ]);
  const invoice = new Map(invoices.map((i) => [i.id, i]));
  const customerName = new Map(customers.map((c) => [c.id, c.name]));
  const bill = new Map(bills.map((b) => [b.id, b]));
  const productName = new Map(products.map((p) => [p.id, p.name]));
  // Payroll counts on the day its wages were booked.
  const wagesDay = new Map(transactions.filter((t) => t.id.startsWith("payroll-")).map((t) => [t.id.slice(8).split("-")[0], t.date]));

  const input: LedgerInput = {
    opening: opening && { date: opening.date, amounts: opening.amounts as Partial<Record<AccountKey, number>> },
    categories,
    transactions,
    invoices: invoices.map((i) => ({ id: i.id, number: i.invoiceNumber, customer: customerName.get(i.customerId) ?? "a deleted customer", date: i.issueDate, draft: i.status === "DRAFT", total: i.totalAmount, taxRate: i.taxRate })),
    payments: payments.map((p) => ({ invoiceId: p.invoiceId, number: invoice.get(p.invoiceId)?.invoiceNumber ?? "", amount: p.amount, date: p.paidAt, transactionId: p.transactionId })),
    creditNotes: creditNotes.map((n) => ({ invoiceId: n.invoiceId, number: n.creditNumber, amount: n.amount, date: n.createdAt, taxRate: invoice.get(n.invoiceId)?.taxRate ?? 0 })),
    bills: bills.map((b) => ({ id: b.id, number: b.billNumber, supplier: b.supplier.name, date: b.issueDate, total: b.totalAmount, tax: b.taxAmount, category: b.category, transactionId: b.transactionId, purchaseOrderId: b.purchaseOrderId })),
    billPayments: billPayments.map((p) => ({ billId: p.billId, number: bill.get(p.billId)?.billNumber ?? "", supplier: bill.get(p.billId)?.supplier.name ?? "", amount: p.amount, date: p.paidAt })),
    payroll: runs.map((r) => {
      const t = { gross: 0, net: 0, paye: 0, uif: 0, other: 0, employerUif: 0, sdl: 0 };
      for (const i of r.items) {
        const p = payParts(i);
        const e = employerParts(i.grossPay, p.uif, employer?.paysSdl ?? false);
        t.gross += i.grossPay;
        t.net += i.netPay;
        t.paye += p.paye;
        t.uif += p.uif;
        t.other += i.grossPay - i.netPay - p.paye - p.uif;
        t.employerUif += e.uif;
        t.sdl += e.sdl;
      }
      return { ...t, id: r.id, date: wagesDay.get(r.id) ?? r.processedAt ?? r.periodEnd, label: `${formatDate(r.periodStart)} to ${formatDate(r.periodEnd)}` };
    }),
    sars: sars.map((s) => ({ month: s.month, amount: s.amount, date: s.paidAt })),
    movements: movements.map((m) => ({ ...m, product: productName.get(m.productId) ?? "a deleted product" })),
    movedPerProduct: moved,
    revaluations: changes.map((c) => ({ date: c.at, amount: c.amount, productId: c.productId, product: productName.get(c.productId) ?? "a deleted product" })),
    products: products.map((p) => ({ id: p.id, name: p.name, since: p.createdAt, value: p.stockQty * p.cost })),
  };
  return { entries: buildLedger(input), categories: input.categories, opening: input.opening, used: [...new Map(transactions.filter((t) => !t.id.startsWith("payroll-") && !t.id.startsWith("sars-") && !t.invoiceId && !t.purchaseOrderId).map((t) => [`${t.type}|${t.category.trim().toLowerCase()}`, { type: t.type, category: t.category.trim() }])).values()] };
});
