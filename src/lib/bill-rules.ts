/* Supplier bill rules shared by the actions, the pages and tests. Pure. */
import { daysLate } from "@/lib/ageing";
import { formatCurrency } from "@/lib/utils";

export type BillStatus = "OPEN" | "PART" | "OVERDUE" | "PAID";
export const BILL_STATUS_LABEL: Record<BillStatus, string> = { OPEN: "To pay", PART: "Part paid", OVERDUE: "Overdue", PAID: "Paid" };

const cents = (n: number) => Math.round(n * 100) / 100;

export const billBalance = (b: { totalAmount: number; amountPaid: number }) => Math.max(0, cents(b.totalAmount - b.amountPaid));

export function billStatus(b: { totalAmount: number; amountPaid: number; dueDate: Date }, now = new Date()): BillStatus {
  if (billBalance(b) === 0) return "PAID";
  if (daysLate(b.dueDate, now) > 0) return "OVERDUE";
  return b.amountPaid > 0 ? "PART" : "OPEN";
}

export const formatBillNumber = (n: number) => `BILL${String(n).padStart(4, "0")}`;

/** The VAT inside an amount that includes it. */
export const vatInside = (total: number, rate: number) => (rate > 0 ? cents((total * rate) / (100 + rate)) : 0);

/** Why a payment can't be recorded, or null. */
export function billPaymentBlocker(amount: number, balance: number): string | null {
  if (!Number.isFinite(amount) || amount <= 0) return "Enter an amount above zero.";
  if (cents(amount) > balance) return `That's more than the ${formatCurrency(balance)} still to pay.`;
  return null;
}

/** How a supplier's bill compares with the order it is for. Small rounding
 * (under 1%) is not worth a warning. */
export function orderDifference(billTotal: number, billTax: number, orderTotal: number): number {
  if (orderTotal <= 0) return 0;
  // Orders carry no VAT, so either figure may be the one that matches.
  const gaps = [billTotal - orderTotal, billTotal - billTax - orderTotal];
  const gap = gaps.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
  return Math.abs(gap) < orderTotal * 0.01 ? 0 : cents(gap);
}
