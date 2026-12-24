import "server-only";
import { endOfMonth } from "date-fns";
import { balanceDue } from "@/lib/invoice-rules";
import { customerScope, dealScope } from "@/lib/crm-access";
import { db } from "@/lib/db";
import type { ModuleKey } from "@/lib/role-access";
import { formatQty } from "@/lib/quantity";
import { lowStockAt } from "@/lib/stock";
import { formatCurrency } from "@/lib/utils";

/* What the assistant opens with: the things waiting today, counted from the
   records themselves. No AI is used here, so it costs no request, is there
   at once and is never a guess. */

export type BriefItem = {
  kind: "invoice" | "stock" | "ticket" | "order" | "deal";
  urgent: boolean;
  title: string;
  detail: string;
  href: string;
  /** The question sent to the assistant when picked. */
  ask: string;
};
export type Brief = { items: BriefItem[]; ideas: string[]; isNew: boolean };

const s = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export async function getCopilotBrief(companyId: string, branchId: string | null, can: (key: ModuleKey) => boolean): Promise<Brief> {
  const now = new Date();
  const inBranch = branchId ? { branchId } : {};
  const scope = await customerScope();
  const mine = Object.keys(scope).length ? { customer: scope } : {};
  const none = Promise.resolve([] as never[]);

  const [invoices, low, tickets, orders, deals, customers, products] = await Promise.all([
    can("invoicing") ? db.invoice.findMany({ where: { companyId, ...inBranch, ...mine, status: "OVERDUE" }, orderBy: { dueDate: "asc" }, select: { totalAmount: true, amountPaid: true, amountCredited: true, customer: { select: { name: true } } } }) : none,
    can("inventory") ? lowStockAt(companyId, branchId) : none,
    can("support") ? db.ticket.findMany({ where: { companyId, ...mine, status: { in: ["OPEN", "IN_PROGRESS"] }, priority: "HIGH" }, orderBy: { createdAt: "asc" }, select: { subject: true } }) : none,
    can("sales") ? db.order.findMany({ where: { companyId, ...inBranch, ...mine, status: { in: ["PENDING", "CONFIRMED"] } }, orderBy: { createdAt: "asc" }, select: { status: true, totalAmount: true } }) : none,
    can("crm") ? db.deal.findMany({ where: { companyId, ...(await dealScope()), stage: { in: ["NEW", "QUALIFIED", "PROPOSAL", "NEGOTIATION"] }, expectedClose: { lte: endOfMonth(now) } }, orderBy: { value: "desc" }, select: { title: true, value: true } }) : none,
    db.customer.count({ where: { companyId } }),
    db.product.count({ where: { companyId } }),
  ]);

  const items: BriefItem[] = [];
  if (invoices.length) {
    const owed = new Map<string, number>();
    for (const i of invoices) owed.set(i.customer.name, (owed.get(i.customer.name) ?? 0) + balanceDue(i));
    const [name, amount] = [...owed].sort((a, b) => b[1] - a[1])[0];
    const total = [...owed.values()].reduce((a, b) => a + b, 0);
    items.push({
      kind: "invoice",
      urgent: true,
      title: `${s(invoices.length, "invoice")} overdue, ${formatCurrency(total)}`,
      detail: owed.size > 1 ? `${name} owes the most: ${formatCurrency(amount)}` : `All owed by ${name}`,
      href: "/dashboard/invoicing",
      ask: "Which invoices are overdue, and who should I remind first?",
    });
  }
  if (tickets.length) {
    items.push({ kind: "ticket", urgent: true, title: `${s(tickets.length, "urgent ticket")} open`, detail: tickets[0].subject, href: "/dashboard/support", ask: "Which support tickets are urgent, and what should I do about them?" });
  }
  if (low.length) {
    const count = new Set(low.map((r) => r.productId)).size;
    items.push({ kind: "stock", urgent: false, title: `${s(count, "product")} low on stock`, detail: `${low[0].productName}: ${formatQty(low[0].quantity)} left at ${low[0].branchName}`, href: "/dashboard/inventory", ask: "Which products are low on stock, and at which branch?" });
  }
  if (orders.length) {
    const pending = orders.filter((o) => o.status === "PENDING").length;
    items.push({
      kind: "order",
      urgent: false,
      title: `${s(orders.length, "open order")}, ${formatCurrency(orders.reduce((a, o) => a + o.totalAmount, 0))}`,
      detail: pending ? `${s(pending, "order")} still to confirm` : "Confirmed, waiting to be delivered",
      href: "/dashboard/sales",
      ask: "Which orders are still open, oldest first?",
    });
  }
  if (deals.length) {
    items.push({ kind: "deal", urgent: false, title: `${s(deals.length, "deal")} due to close this month`, detail: `${deals[0].title}, ${formatCurrency(deals[0].value, { cents: false })}`, href: "/dashboard/crm/deals", ask: "Which deals might close this month, and which need attention?" });
  }
  // Only questions this person's role can get an answer to.
  const isNew = customers === 0 && products === 0;
  const ideas = isNew
    ? ["What can you do for me?", "How do I start with my first invoice?"]
    : [
        "What needs my attention today?",
        ...(can("sales") ? ["How are sales this month?"] : []),
        ...(can("accounting") ? ["What did we spend the most on last month?"] : []),
        ...(can("crm") ? ["How much is in the pipeline?"] : []),
      ];
  return { items, ideas, isNew };
}
