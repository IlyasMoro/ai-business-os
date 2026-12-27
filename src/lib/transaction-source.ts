import "server-only";
import { db } from "@/lib/db";
import { payrollRunOf } from "@/lib/payroll-booking";

/** The record that booked a transaction, when there is one. Its amount, type
 * and date belong to that record: changing them in Accounting would leave an
 * invoice "paid" with no money behind it, or a received order with no cost. */
export type TransactionSource = { kind: "invoice" | "purchase order" | "payroll run" | "supplier bill" | "SARS payment"; label: string; href: string; undo: string };

export async function transactionSource(companyId: string, transactionId: string): Promise<TransactionSource | null> {
  const runId = payrollRunOf(transactionId);
  if (runId) {
    const run = await db.payrollRun.findFirst({ where: { id: runId, companyId, status: "PAID" }, select: { id: true } });
    return run ? { kind: "payroll run", label: "a paid payroll run", href: `/dashboard/payroll/${runId}`, undo: "Move the run back to Processed to take it out." } : null;
  }
  const payment = await db.invoicePayment.findFirst({
    where: { transactionId, companyId },
    select: { invoice: { select: { id: true, invoiceNumber: true } } },
  });
  if (payment) {
    return { kind: "invoice", label: `a payment on invoice ${payment.invoice.invoiceNumber}`, href: `/dashboard/invoicing/${payment.invoice.id}`, undo: "Remove the payment on the invoice to take it out." };
  }
  const po = await db.purchaseOrder.findFirst({ where: { companyId, status: "RECEIVED", transactions: { some: { id: transactionId } } }, select: { id: true, poNumber: true } });
  if (po) return { kind: "purchase order", label: `purchase order ${po.poNumber}`, href: `/dashboard/procurement/${po.id}`, undo: "Undo the receipt on the purchase order to take it out." };
  const bill = await db.supplierBill.findFirst({ where: { companyId, transactionId }, select: { id: true, billNumber: true } });
  if (bill) return { kind: "supplier bill", label: `supplier bill ${bill.billNumber}`, href: `/dashboard/accounting/bills/${bill.id}`, undo: "Change or delete the bill instead." };
  if (transactionId.startsWith("sars-")) return { kind: "SARS payment", label: "a payment to SARS", href: "/dashboard/payroll/sars", undo: "Remove the payment there to take it out." };
  return null;
}
