import { formatDate } from "@/lib/utils";
import "server-only";
import { getLateOrders, getLotAlerts } from "@/lib/alerts-data";
import { db } from "@/lib/db";
import { lowStockAt } from "@/lib/stock";

export type Notification = {
  id: string;
  severity: "high" | "medium";
  message: string;
  href: string;
};

export async function getNotifications(companyId: string, isOwner = false): Promise<Notification[]> {
  const now = new Date();

  const [overdueInvoices, lowStock, branchCount, urgentTickets, pendingActions, warnings] = await Promise.all([
    db.invoice.findMany({
      where: {
        companyId,
        OR: [{ status: "OVERDUE" }, { status: "SENT", dueDate: { lt: now } }],
      },
      select: { id: true, invoiceNumber: true, customer: { select: { name: true } } },
      orderBy: { dueDate: "asc" },
      take: 5,
    }),
    lowStockAt(companyId, null),
    db.branch.count({ where: { companyId, active: true } }),
    db.ticket.findMany({
      where: { companyId, status: { in: ["OPEN", "IN_PROGRESS"] }, priority: "HIGH" },
      select: { id: true, subject: true },
      orderBy: { createdAt: "asc" },
      take: 5,
    }),
    db.aiAction.findMany({
      where: { companyId, status: "PENDING" },
      select: { id: true, summary: true },
      orderBy: { createdAt: "asc" },
      take: 5,
    }),
    // Fraud watch is between the system and the owner.
    isOwner ? db.fraudAlert.findMany({ where: { companyId, status: "OPEN", level: "HIGH" }, select: { id: true, title: true }, orderBy: { createdAt: "desc" }, take: 3 }) : [],
  ]);

  const notifications: Notification[] = warnings.map((w) => ({ id: `fraud-${w.id}`, severity: "high", message: w.title, href: "/dashboard/security" }));

  for (const inv of overdueInvoices) {
    notifications.push({
      id: `invoice-${inv.id}`,
      severity: "high",
      message: `Invoice ${inv.invoiceNumber} for ${inv.customer.name} is overdue`,
      href: `/dashboard/invoicing/${inv.id}`,
    });
  }

  // Low stock is per branch; name the branch once there is more than one.
  for (const row of lowStock.slice(0, 5)) {
    const where = branchCount > 1 ? ` at ${row.branchName}` : "";
    notifications.push({
      id: `product-${row.productId}-${row.branchId}`,
      severity: "medium",
      message: `${row.productName} is low on stock${where} (${row.quantity} left)`,
      href: `/dashboard/inventory/${row.productId}`,
    });
  }

  for (const t of urgentTickets) {
    notifications.push({
      id: `ticket-${t.id}`,
      severity: "high",
      message: `Urgent ticket: ${t.subject}`,
      href: `/dashboard/support/${t.id}`,
    });
  }

  // Automation drafts wait for an owner or admin to approve them.
  const [suggestedTransfers, suggestedOrders] = await Promise.all([
    db.stockTransfer.findMany({
      where: { companyId, autoCreated: true, status: "DRAFT" },
      select: { id: true, transferNumber: true, toBranch: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
      take: 5,
    }),
    db.purchaseOrder.findMany({
      where: { companyId, autoCreated: true, status: "DRAFT" },
      select: { id: true, branch: { select: { name: true } } },
      orderBy: { createdAt: "asc" },
      take: 5,
    }),
  ]);
  for (const t of suggestedTransfers) {
    notifications.push({
      id: `transfer-${t.id}`,
      severity: "medium",
      message: `Transfer ${t.transferNumber} to ${t.toBranch.name} suggested by automation, needs approval`,
      href: `/dashboard/transfers/${t.id}`,
    });
  }
  for (const po of suggestedOrders) {
    notifications.push({
      id: `po-${po.id}`,
      severity: "medium",
      message: `Reorder${po.branch ? ` for ${po.branch.name}` : ""} drafted by automation, needs approval`,
      href: `/dashboard/procurement/${po.id}`,
    });
  }

  // Late purchase orders, stalled sales orders and expiring lots
  // (lib/alerts-data.ts), a few of each.
  const [late, lotAlerts] = await Promise.all([getLateOrders(companyId, 3), getLotAlerts(companyId, 3)]);
  for (const po of late.purchaseOrders) {
    notifications.push({
      id: `po-late-${po.id}`,
      severity: "medium",
      message: `${po.poNumber} from ${po.supplierName} is ${po.daysLate} day${po.daysLate === 1 ? "" : "s"} late`,
      href: `/dashboard/procurement/${po.id}`,
    });
  }
  for (const o of late.salesOrders) {
    notifications.push({
      id: `order-stalled-${o.id}`,
      severity: "medium",
      message: `${o.orderNumber} for ${o.customerName} confirmed but not fulfilled after ${o.daysWaiting} days`,
      href: `/dashboard/sales/${o.id}`,
    });
  }
  for (const lot of lotAlerts) {
    notifications.push({
      id: `lot-${lot.lotId}`,
      severity: lot.expired ? "high" : "medium",
      message: `${lot.productName} lot ${lot.lotNumber} (${lot.quantity} at ${lot.branchName}) ${lot.expired ? "has expired" : `expires ${formatDate(lot.expiresAt)}`}`,
      href: `/dashboard/inventory/${lot.productId}`,
    });
  }

  // CRM reminders past their due time, oldest first.
  const overdueReminders = await db.followUp.findMany({
    where: { companyId, doneAt: null, dueAt: { lt: now } },
    select: { id: true, title: true, customer: { select: { id: true, name: true } } },
    orderBy: { dueAt: "asc" },
    take: 5,
  });
  for (const r of overdueReminders) {
    notifications.push({
      id: `reminder-${r.id}`,
      severity: "medium",
      message: `Overdue reminder: ${r.title} (${r.customer.name})`,
      href: `/dashboard/crm/${r.customer.id}`,
    });
  }

  for (const a of pendingActions) {
    notifications.push({
      id: `ai-action-${a.id}`,
      severity: "medium",
      message: a.summary,
      href: `/dashboard/assistant`,
    });
  }

  return notifications;
}
