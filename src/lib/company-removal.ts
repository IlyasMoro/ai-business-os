import type { Prisma } from "@/generated/prisma/client";

/**
 * Removes companies with everything in them, the one time the audit log lets
 * go. Products refuse to go while an order, invoice or purchase line points
 * at them (which protects history day to day), so those lines go first.
 */
export async function removeCompanies(tx: Prisma.TransactionClient, companyIds: string[]) {
  const where = { companyId: { in: companyIds } };
  await tx.$executeRaw`SELECT set_config('aibos.purge', 'on', true)`;
  await tx.taskComment.deleteMany({ where: { task: { project: { companyId: { in: companyIds } } } } });
  await tx.ticketMessage.deleteMany({ where: { ticket: { companyId: { in: companyIds } } } });
  await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrder: { companyId: { in: companyIds } } } });
  await tx.stockTransferItem.deleteMany({ where: { transfer: { companyId: { in: companyIds } } } });
  await tx.lotMovement.deleteMany({ where });
  await tx.stockLot.deleteMany({ where });
  await tx.workOrder.deleteMany({ where });
  await tx.bomLine.deleteMany({ where });
  await tx.returnItem.deleteMany({ where: { rma: { companyId: { in: companyIds } } } });
  await tx.orderItem.deleteMany({ where: { order: { companyId: { in: companyIds } } } });
  await tx.invoiceLineItem.deleteMany({ where: { invoice: { companyId: { in: companyIds } } } });
  await tx.quoteItem.deleteMany({ where: { quote: { companyId: { in: companyIds } } } });
  await tx.dealItem.deleteMany({ where: { deal: { companyId: { in: companyIds } } } });
  await tx.aiAction.deleteMany({ where });
  await tx.payrollItem.deleteMany({ where: { payrollRun: { companyId: { in: companyIds } } } });

  await tx.deliveryNote.deleteMany({ where });
  await tx.supplierBill.deleteMany({ where });
  await tx.purchaseOrder.deleteMany({ where });
  await tx.order.deleteMany({ where });
  await tx.transaction.deleteMany({ where });
  await tx.invoice.deleteMany({ where });
  await tx.payrollRun.deleteMany({ where });

  await tx.company.deleteMany({ where: { id: { in: companyIds } } });
  await tx.changeLog.deleteMany({ where });
  await tx.auditSeal.deleteMany({ where });
}
