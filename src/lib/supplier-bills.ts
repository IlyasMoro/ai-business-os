import "server-only";
import { db } from "@/lib/db";
import { formatBillNumber } from "@/lib/bill-rules";

type Tx = Parameters<Parameters<typeof db.$transaction>[0]>[0];

export async function takeBillNumber(tx: Tx, companyId: string): Promise<string> {
  const { supplierBillSeq } = await tx.company.update({ where: { id: companyId }, data: { supplierBillSeq: { increment: 1 } }, select: { supplierBillSeq: true } });
  return formatBillNumber(supplierBillSeq);
}

export const dueAfter = (from: Date, days: number) => new Date(from.getTime() + days * 86_400_000);

/** The bill for a received purchase order, for the expense it just booked. */
export async function billForReceipt(tx: Tx, o: { companyId: string; purchaseOrderId: string; transactionId: string; total: number; category: string; branchId: string | null }) {
  const po = await tx.purchaseOrder.findUniqueOrThrow({ where: { id: o.purchaseOrderId }, select: { supplierId: true, supplier: { select: { paymentDays: true } } } });
  const now = new Date();
  await tx.supplierBill.create({
    data: {
      billNumber: await takeBillNumber(tx, o.companyId),
      supplierId: po.supplierId,
      purchaseOrderId: o.purchaseOrderId,
      transactionId: o.transactionId,
      issueDate: now,
      dueDate: dueAfter(now, po.supplier.paymentDays),
      category: o.category,
      totalAmount: o.total,
      companyId: o.companyId,
      branchId: o.branchId,
    },
  });
}

/** Recomputes what is paid from the payments themselves, so it can't drift. */
export async function settleBill(tx: Tx, billId: string) {
  const { _sum } = await tx.billPayment.aggregate({ where: { billId }, _sum: { amount: true } });
  const amountPaid = Math.round((_sum.amount ?? 0) * 100) / 100;
  await tx.supplierBill.update({ where: { id: billId }, data: { amountPaid } });
}

export async function recordBillPayment(
  tx: Tx,
  p: { companyId: string; billId: string; amount: number; paidAt: Date; method: "CASH" | "CARD" | "BANK_TRANSFER" | "OTHER"; reference: string | null; userId: string | null }
) {
  const payment = await tx.billPayment.create({ data: p, select: { id: true } });
  await settleBill(tx, p.billId);
  return payment.id;
}
