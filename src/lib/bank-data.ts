import "server-only";
import { db } from "@/lib/db";
import { balanceDue } from "@/lib/invoice-rules";
import { billBalance } from "@/lib/bill-rules";
import { formatCurrency, formatDate } from "@/lib/utils";
import type { Open, Recorded } from "@/lib/bank-match";

type Client = Pick<typeof db, "invoicePayment" | "billPayment" | "transaction" | "payrollRun" | "sarsPayment" | "bankMatch" | "invoice" | "supplierBill">;

/** Money AIBOS says has moved, that no bank line is matched with yet.
 * Amounts are signed like the bank's: in is positive. */
export async function recordedMoney(client: Client, companyId: string, from: Date, to: Date): Promise<Recorded[]> {
  const range = { gte: new Date(from.getTime() - 12 * 86_400_000), lte: new Date(to.getTime() + 12 * 86_400_000) };
  const [payments, billPayments, transactions, runs, sars, matched] = await Promise.all([
    client.invoicePayment.findMany({ where: { companyId, paidAt: range }, select: { id: true, amount: true, paidAt: true, transactionId: true, invoice: { select: { invoiceNumber: true, customer: { select: { name: true } } } } } }),
    client.billPayment.findMany({ where: { companyId, paidAt: range }, select: { id: true, amount: true, paidAt: true, bill: { select: { billNumber: true, reference: true, supplier: { select: { name: true } } } } } }),
    client.transaction.findMany({ where: { companyId, date: range }, select: { id: true, type: true, category: true, amount: true, date: true, description: true, purchaseOrderId: true } }),
    client.payrollRun.findMany({ where: { companyId, status: "PAID", processedAt: range }, select: { id: true, processedAt: true, periodEnd: true, items: { select: { id: true, netPay: true, employee: { select: { name: true } } } } } }),
    client.sarsPayment.findMany({ where: { companyId, paidAt: range }, select: { id: true, month: true, amount: true, paidAt: true } }),
    client.bankMatch.findMany({ where: { line: { companyId } }, select: { kind: true, recordId: true } }),
  ]);
  const bills = await client.supplierBill.findMany({ where: { companyId, transactionId: { in: transactions.map((t) => t.id) } }, select: { transactionId: true } });
  // Booked by an invoice, a bill, payroll or a SARS payment: those have their own row.
  const own = new Set([...payments.map((p) => p.transactionId), ...bills.map((b) => b.transactionId)]);
  const taken = new Set(matched.map((m) => `${m.kind}:${m.recordId}`));
  const all: Recorded[] = [
    ...payments.map((p) => ({ kind: "INVOICE_PAYMENT" as const, id: p.id, amount: p.amount, date: p.paidAt, label: `${p.invoice.customer.name} paid ${p.invoice.invoiceNumber}`, who: p.invoice.customer.name })),
    ...billPayments.map((p) => ({ kind: "BILL_PAYMENT" as const, id: p.id, amount: -p.amount, date: p.paidAt, label: `Paid ${p.bill.supplier.name} for ${p.bill.reference ?? p.bill.billNumber}`, who: p.bill.supplier.name })),
    ...transactions
      .filter((t) => !own.has(t.id) && !t.id.startsWith("payroll-") && !t.id.startsWith("sars-"))
      .map((t) => ({ kind: "TRANSACTION" as const, id: t.id, amount: t.type === "INCOME" ? t.amount : -t.amount, date: t.date, label: `${t.category}${t.description ? `: ${t.description.slice(0, 80)}` : ""}`, who: `${t.description ?? ""} ${t.category}` })),
    ...runs.flatMap((r) => {
      // Either one bulk payment for the run, or one per person; never both.
      const separate = r.items.some((i) => taken.has(`PAYROLL_ITEM:${i.id}`));
      const bulk = taken.has(`PAYROLL_RUN:${r.id}`);
      return [
        ...(separate || r.items.length < 2 ? [] : [{ kind: "PAYROLL_RUN" as const, id: r.id, amount: -r.items.reduce((s, i) => s + i.netPay, 0), date: r.processedAt!, label: `All pay for the run to ${formatDate(r.periodEnd)}`, who: "salaries wages payroll" }]),
        ...(bulk ? [] : r.items.map((i) => ({ kind: "PAYROLL_ITEM" as const, id: i.id, amount: -i.netPay, date: r.processedAt!, label: `Pay of ${i.employee.name}`, who: i.employee.name }))),
      ];
    }),
    ...sars.map((s) => ({ kind: "SARS_PAYMENT" as const, id: s.id, amount: -s.amount, date: s.paidAt, label: `SARS payment for ${s.month}`, who: "SARS" })),
  ];
  return all.filter((r) => !taken.has(`${r.kind}:${r.id}`));
}

/** Invoices and bills still to be paid. */
export async function openMoney(client: Client, companyId: string): Promise<Open[]> {
  const [invoices, bills] = await Promise.all([
    client.invoice.findMany({ where: { companyId, status: { in: ["SENT", "OVERDUE"] } }, select: { id: true, invoiceNumber: true, totalAmount: true, amountPaid: true, amountCredited: true, customerId: true, customer: { select: { name: true } } }, orderBy: { dueDate: "asc" } }),
    client.supplierBill.findMany({ where: { companyId }, select: { id: true, billNumber: true, reference: true, totalAmount: true, amountPaid: true, supplierId: true, supplier: { select: { name: true } } }, orderBy: { dueDate: "asc" } }),
  ]);
  return [
    ...invoices.map((i) => ({ kind: "INVOICE" as const, id: i.id, number: i.invoiceNumber, reference: null, personId: i.customerId, who: i.customer.name, balance: balanceDue(i) })),
    ...bills.map((b) => ({ kind: "BILL" as const, id: b.id, number: b.billNumber, reference: b.reference, personId: b.supplierId, who: b.supplier.name, balance: billBalance(b) })),
  ].filter((o) => o.balance > 0);
}

/** What the lines already matched belong to, in words. */
export async function matchLabels(companyId: string, matches: { kind: string; recordId: string }[]): Promise<Map<string, { label: string; href: string }>> {
  const ids = (kind: string) => matches.filter((m) => m.kind === kind).map((m) => m.recordId);
  const [payments, billPayments, transactions, runs, items, sars] = await Promise.all([
    db.invoicePayment.findMany({ where: { companyId, id: { in: ids("INVOICE_PAYMENT") } }, select: { id: true, invoice: { select: { id: true, invoiceNumber: true, customer: { select: { name: true } } } } } }),
    db.billPayment.findMany({ where: { companyId, id: { in: ids("BILL_PAYMENT") } }, select: { id: true, bill: { select: { id: true, billNumber: true, supplier: { select: { name: true } } } } } }),
    db.transaction.findMany({ where: { companyId, id: { in: ids("TRANSACTION") } }, select: { id: true, category: true } }),
    db.payrollRun.findMany({ where: { companyId, id: { in: ids("PAYROLL_RUN") } }, select: { id: true, periodEnd: true } }),
    db.payrollItem.findMany({ where: { payrollRun: { companyId }, id: { in: ids("PAYROLL_ITEM") } }, select: { id: true, payrollRunId: true, employee: { select: { name: true } } } }),
    db.sarsPayment.findMany({ where: { companyId, id: { in: ids("SARS_PAYMENT") } }, select: { id: true, month: true } }),
  ]);
  const labels: [string, { label: string; href: string }][] = [
    ...payments.map((p) => [`INVOICE_PAYMENT:${p.id}`, { label: `${p.invoice.invoiceNumber}, ${p.invoice.customer.name}`, href: `/dashboard/invoicing/${p.invoice.id}` }] as [string, { label: string; href: string }]),
    ...billPayments.map((p) => [`BILL_PAYMENT:${p.id}`, { label: `${p.bill.billNumber}, ${p.bill.supplier.name}`, href: `/dashboard/accounting/bills/${p.bill.id}` }] as [string, { label: string; href: string }]),
    ...transactions.map((t) => [`TRANSACTION:${t.id}`, { label: t.category, href: `/dashboard/accounting/${t.id}` }] as [string, { label: string; href: string }]),
    ...runs.map((r) => [`PAYROLL_RUN:${r.id}`, { label: `Payroll to ${formatDate(r.periodEnd)}`, href: `/dashboard/payroll/${r.id}` }] as [string, { label: string; href: string }]),
    ...items.map((i) => [`PAYROLL_ITEM:${i.id}`, { label: `Pay of ${i.employee.name}`, href: `/dashboard/payroll/${i.payrollRunId}` }] as [string, { label: string; href: string }]),
    ...sars.map((s) => [`SARS_PAYMENT:${s.id}`, { label: `SARS, ${s.month}`, href: "/dashboard/payroll/sars" }] as [string, { label: string; href: string }]),
  ];
  return new Map(labels);
}

/** Why a payment can't be removed while the bank line it belongs to points at it. */
export async function bankMatchBlocker(companyId: string, kind: Recorded["kind"], recordId: string): Promise<string | null> {
  const m = await db.bankMatch.findFirst({ where: { kind, recordId, line: { companyId } }, select: { line: { select: { date: true, amount: true } } } });
  return m ? `This is matched with ${formatCurrency(m.line.amount)} on your bank statement of ${formatDate(m.line.date)}. Undo the match under Accounting, Bank first.` : null;
}
