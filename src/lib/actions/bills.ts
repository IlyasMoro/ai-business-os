"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/dal";
import { db } from "@/lib/db";
import { resolveNewRecordBranch } from "@/lib/branches";
import { bankMatchBlocker } from "@/lib/bank-data";
import { booksLocked } from "@/lib/fraud-guard";
import { billBalance, billPaymentBlocker } from "@/lib/bill-rules";
import { recordBillPayment, settleBill, takeBillNumber } from "@/lib/supplier-bills";
import { PAYMENT_METHODS } from "@/lib/invoice-rules";
import { parseMoney } from "@/lib/protection";
import { formatCurrency } from "@/lib/utils";

const LIST = "/dashboard/accounting/bills";
const text = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max);
const why = (to: string, message: string): never => redirect(`${to}${to.includes("?") ? "&" : "?"}why=${encodeURIComponent(message)}`);

/** "2026-12-27" to a date, or null. */
function day(f: FormData, k: string): Date | null {
  const raw = text(f, k);
  const d = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(raw) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

function refresh() {
  revalidatePath("/dashboard/accounting", "layout");
  revalidatePath("/dashboard");
}

export type BillFormState = { message: string } | undefined;

function readBill(f: FormData) {
  const [issueDate, dueDate, total] = [day(f, "issueDate"), day(f, "dueDate"), parseMoney(f.get("totalAmount"))];
  const tax = text(f, "taxAmount") ? parseMoney(f.get("taxAmount")) : 0;
  if (!issueDate || !dueDate) return { problem: "Enter the bill's date and when it is due." } as const;
  if (dueDate < issueDate) return { problem: "The due date can't be before the bill's date." } as const;
  if (total === null || total <= 0) return { problem: "Enter the total of the bill." } as const;
  if (tax === null || tax >= total) return { problem: "The VAT has to be part of the total, so less than it." } as const;
  return { issueDate, dueDate, totalAmount: Math.round(total * 100) / 100, taxAmount: Math.round(tax * 100) / 100, reference: text(f, "reference", 100) || null, note: text(f, "note") || null } as const;
}

/** The same supplier invoice number twice is nearly always one bill entered twice. */
async function sameReference(companyId: string, supplierId: string, reference: string | null, exceptId?: string) {
  if (!reference) return null;
  return db.supplierBill.findFirst({ where: { companyId, supplierId, reference: { equals: reference, mode: "insensitive" }, ...(exceptId && { id: { not: exceptId } }) }, select: { billNumber: true } });
}

export async function createBill(_state: BillFormState, formData: FormData): Promise<BillFormState> {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const { companyId } = session;
  const bill = readBill(formData);
  if ("problem" in bill) return { message: bill.problem! };
  const category = text(formData, "category", 100);
  if (!category) return { message: "Choose what the bill is for." };
  const supplier = await db.supplier.findFirst({ where: { id: text(formData, "supplierId"), companyId }, select: { id: true, name: true } });
  if (!supplier) return { message: "Choose the supplier." };
  const twin = await sameReference(companyId, supplier.id, bill.reference);
  if (twin) return { message: `${supplier.name}'s invoice ${bill.reference} is already here as ${twin.billNumber}.` };
  const locked = await booksLocked(companyId, bill.issueDate);
  if (locked) return { message: locked };

  const branchId = await resolveNewRecordBranch(formData);
  const id = await db.$transaction(async (tx) => {
    const billNumber = await takeBillNumber(tx, companyId);
    const expense = await tx.transaction.create({
      data: { type: "EXPENSE", category, amount: bill.totalAmount, date: bill.issueDate, description: `Bill ${billNumber} from ${supplier.name}`, companyId, branchId },
      select: { id: true },
    });
    const made = await tx.supplierBill.create({ data: { ...bill, billNumber, category, supplierId: supplier.id, transactionId: expense.id, companyId, branchId }, select: { id: true } });
    return made.id;
  });
  refresh();
  redirect(`${LIST}/${id}`);
}

/** Fills in the supplier's own invoice on a bill. The total can change until
 * something is paid; the expense in Accounting follows it. */
export async function updateBill(billId: string, formData: FormData) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const back = `${LIST}/${billId}`;
  const current = await db.supplierBill.findFirst({ where: { id: billId, companyId }, select: { issueDate: true, totalAmount: true, amountPaid: true, supplierId: true, transactionId: true, purchaseOrderId: true } });
  if (!current) redirect(LIST);
  const bill = readBill(formData);
  if ("problem" in bill) return why(back, bill.problem!);
  const twin = await sameReference(companyId, current.supplierId, bill.reference, billId);
  if (twin) return why(back, `Invoice ${bill.reference} of this supplier is already here as ${twin.billNumber}.`);
  if (bill.totalAmount !== current.totalAmount && current.amountPaid > 0) return why(back, "Money was already paid on this bill, so its total can't change. Remove the payment first.");
  // The delivery booked the cost of goods on the day they arrived; that day stays.
  const issueDate = current.purchaseOrderId ? current.issueDate : bill.issueDate;
  if (bill.totalAmount !== current.totalAmount || issueDate.getTime() !== current.issueDate.getTime()) {
    const locked = await booksLocked(companyId, current.issueDate, issueDate);
    if (locked) return why(back, locked);
  }
  await db.$transaction(async (tx) => {
    await tx.supplierBill.update({ where: { id: billId }, data: { ...bill, issueDate } });
    if (current.transactionId) await tx.transaction.updateMany({ where: { id: current.transactionId, companyId }, data: { amount: bill.totalAmount, ...(current.purchaseOrderId ? {} : { date: issueDate }) } });
  });
  refresh();
  redirect(`${back}?saved=1`);
}

export async function deleteBill(billId: string) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const back = `${LIST}/${billId}`;
  const bill = await db.supplierBill.findFirst({ where: { id: billId, companyId }, select: { amountPaid: true, purchaseOrderId: true, transactionId: true, issueDate: true } });
  if (!bill) redirect(LIST);
  if (bill.purchaseOrderId) return why(back, "This bill belongs to a delivery. Undo the receipt on the purchase order to take it out.");
  if (bill.amountPaid > 0) return why(back, "Money was already paid on this bill. Remove the payment first.");
  const locked = await booksLocked(companyId, bill.issueDate);
  if (locked) return why(back, locked);
  await db.$transaction(async (tx) => {
    await tx.supplierBill.delete({ where: { id: billId } });
    if (bill.transactionId) await tx.transaction.deleteMany({ where: { id: bill.transactionId, companyId } });
  });
  refresh();
  redirect(LIST);
}

export async function payBill(billId: string, formData: FormData) {
  const session = await requireRole(["OWNER", "ADMIN"]);
  const { companyId } = session;
  const back = `${LIST}/${billId}`;
  const [amount, paidAt, method] = [parseMoney(formData.get("amount")), day(formData, "paidAt"), PAYMENT_METHODS.find((m) => m.id === formData.get("method"))?.id];
  if (amount === null || !paidAt || !method) return why(back, "Enter the amount, the date and how it was paid.");
  if (paidAt.getTime() > Date.now() + 86_400_000) return why(back, "The payment date can't be in the future.");
  const locked = await booksLocked(companyId, paidAt);
  if (locked) return why(back, locked);

  const problem = await db.$transaction(async (tx) => {
    // Locks the bill, so two people can't pay it at the same moment.
    await tx.$queryRaw`SELECT 1 FROM "SupplierBill" WHERE "id" = ${billId} AND "companyId" = ${companyId} FOR UPDATE`;
    const bill = await tx.supplierBill.findFirst({ where: { id: billId, companyId }, select: { totalAmount: true, amountPaid: true } });
    if (!bill) return "This bill is gone.";
    const blocker = billPaymentBlocker(amount, billBalance(bill));
    if (blocker) return blocker;
    await recordBillPayment(tx, { companyId, billId, amount, paidAt, method, reference: text(formData, "reference", 100) || null, userId: session.userId });
    return null;
  });
  if (problem) return why(back, problem);
  refresh();
  redirect(`${back}?paid=${encodeURIComponent(formatCurrency(amount))}`);
}

export async function removeBillPayment(billId: string, paymentId: string) {
  const { companyId } = await requireRole(["OWNER", "ADMIN"]);
  const back = `${LIST}/${billId}`;
  const payment = await db.billPayment.findFirst({ where: { id: paymentId, billId, companyId }, select: { paidAt: true } });
  if (!payment) redirect(back);
  const locked = await booksLocked(companyId, payment.paidAt);
  if (locked) return why(back, locked);
  const matched = await bankMatchBlocker(companyId, "BILL_PAYMENT", paymentId);
  if (matched) return why(back, matched);
  await db.$transaction(async (tx) => {
    await tx.billPayment.deleteMany({ where: { id: paymentId, billId, companyId } });
    await settleBill(tx, billId);
  });
  refresh();
  redirect(back);
}
