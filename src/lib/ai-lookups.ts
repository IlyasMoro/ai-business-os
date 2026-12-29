import "server-only";
import { endOfMonth, startOfMonth, subMonths } from "date-fns";
import { CHASE_REST_DAYS } from "@/lib/chase";
import { customersToChase } from "@/lib/chase-data";
import { getCurrentUser } from "@/lib/dal";
import { customerScope } from "@/lib/crm-access";
import { db } from "@/lib/db";
import { formatQty } from "@/lib/quantity";
import { lowStockAt } from "@/lib/stock";
import { effectiveReorderLevel } from "@/lib/stock-levels";
import { formatCurrency, formatDate } from "@/lib/utils";
import { FindProductArgs, SpendingArgs } from "@/lib/validation/ai-actions";

/* What the assistant can look up in stock, orders, buying, spending and the
   team. Read only. Amounts and dates come ready to quote. lib/ai.ts has
   already checked that the member's role opens the module (TOOL_MODULE). */

const word = (s: string) => s.toLowerCase().replaceAll("_", " ");
const sign = (unit: string) => (unit === "EACH" ? "" : ` ${unit.toLowerCase()}`);

export async function lookUp(companyId: string, name: string, rawArgs: unknown, branchId: string | null): Promise<unknown> {
  const inBranch = branchId ? { branchId } : {};
  switch (name) {
    case "list_low_stock": {
      const rows = await lowStockAt(companyId, branchId);
      const units = new Map((await db.product.findMany({ where: { companyId, id: { in: rows.map((r) => r.productId) } }, select: { id: true, unit: true } })).map((p) => [p.id, p.unit]));
      return {
        note: "Each line is one product at one branch. Most urgent first.",
        productsLow: new Set(rows.map((r) => r.productId)).size,
        items: rows.slice(0, 25).map((r) => ({
          product: r.productName,
          branch: r.branchName,
          left: `${formatQty(r.quantity)}${sign(units.get(r.productId) ?? "EACH")}`,
          reorderAt: formatQty(effectiveReorderLevel(r)),
        })),
      };
    }
    case "find_product": {
      const parsed = FindProductArgs.safeParse(rawArgs);
      if (!parsed.success) return { error: "Invalid arguments for find_product." };
      const like = { contains: parsed.data.query, mode: "insensitive" as const };
      const products = await db.product.findMany({
        where: { companyId, OR: [{ name: like }, { sku: like }] },
        select: {
          name: true, sku: true, unit: true, unitPrice: true,
          branchStock: { where: { ...inBranch, branch: { active: true } }, select: { quantity: true, branch: { select: { name: true } } } },
        },
        take: 6,
        orderBy: { name: "asc" },
      });
      return {
        products: products.map((p) => ({
          name: p.name,
          sku: p.sku,
          price: formatCurrency(p.unitPrice),
          inStock: `${formatQty(p.branchStock.reduce((s, b) => s + b.quantity, 0))}${sign(p.unit)}`,
          byBranch: p.branchStock.map((b) => `${b.branch.name}: ${formatQty(b.quantity)}${sign(p.unit)}`),
        })),
      };
    }
    case "list_customers_to_chase": {
      const user = await getCurrentUser();
      const list = await customersToChase(companyId, { name: user.name, company: user.company.name });
      return {
        note: `Ready messages for each are on [Who owes you](/dashboard/invoicing/owed), to send by WhatsApp or email. Do not ask again within ${CHASE_REST_DAYS} days.`,
        customers: list.length,
        totalLate: formatCurrency(list.reduce((s, c) => s + c.owed, 0)),
        first: list.slice(0, 15).map((c) => ({ customerId: c.id, name: c.name, late: formatCurrency(c.owed), invoices: c.count, oldestDaysLate: c.days, lastReminded: c.asked ? formatDate(c.asked) : "never", askNow: c.rested, hasEmail: Boolean(c.email) })),
      };
    }
    case "list_open_orders": {
      const scope = await customerScope();
      const where = { companyId, ...inBranch, status: { in: ["PENDING" as const, "CONFIRMED" as const] }, ...(Object.keys(scope).length ? { customer: scope } : {}) };
      const [orders, all] = await Promise.all([
        db.order.findMany({ where, orderBy: { createdAt: "asc" }, take: 20, select: { orderNumber: true, status: true, totalAmount: true, createdAt: true, customer: { select: { name: true } } } }),
        db.order.aggregate({ where, _count: { _all: true }, _sum: { totalAmount: true } }),
      ]);
      return {
        note: "Pending orders wait to be confirmed; confirmed ones wait to be fulfilled. Oldest first.",
        count: all._count._all,
        totalValue: formatCurrency(all._sum.totalAmount ?? 0),
        orders: orders.map((o) => ({ number: o.orderNumber, customer: o.customer.name, status: word(o.status), value: formatCurrency(o.totalAmount), created: formatDate(o.createdAt) })),
      };
    }
    case "list_open_purchase_orders": {
      const orders = await db.purchaseOrder.findMany({
        where: { companyId, ...inBranch, status: { in: ["DRAFT", "ORDERED"] } },
        orderBy: [{ expectedDate: { sort: "asc", nulls: "last" } }],
        take: 20,
        select: { poNumber: true, status: true, totalAmount: true, expectedDate: true, supplier: { select: { name: true } } },
      });
      return {
        note: "Draft purchase orders have not been placed yet. Late means ordered, not received, and past the expected date.",
        purchaseOrders: orders.map((p) => ({
          number: p.poNumber,
          supplier: p.supplier.name,
          status: word(p.status),
          value: formatCurrency(p.totalAmount),
          expected: p.expectedDate ? formatDate(p.expectedDate) : null,
          late: p.status === "ORDERED" && p.expectedDate !== null && p.expectedDate < new Date(new Date().setHours(0, 0, 0, 0)),
        })),
      };
    }
    case "summarize_spending": {
      const parsed = SpendingArgs.safeParse(rawArgs ?? {});
      if (!parsed.success) return { error: "Invalid arguments for summarize_spending." };
      const period = parsed.data.period ?? "this_month";
      const month = subMonths(new Date(), period === "last_month" ? 1 : 0);
      const where = { companyId, ...inBranch, date: { gte: startOfMonth(month), lte: endOfMonth(month) } };
      const [categories, income] = await Promise.all([
        db.transaction.groupBy({ by: ["category"], where: { ...where, type: "EXPENSE" }, _sum: { amount: true }, orderBy: { _sum: { amount: "desc" } } }),
        db.transaction.aggregate({ where: { ...where, type: "INCOME" }, _sum: { amount: true } }),
      ]);
      const spent = categories.reduce((s, c) => s + (c._sum.amount ?? 0), 0);
      const earned = income._sum.amount ?? 0;
      return {
        period,
        ...(period === "this_month" ? { note: "This month is not finished yet." } : {}),
        totalExpenses: formatCurrency(spent),
        totalIncome: formatCurrency(earned),
        net: formatCurrency(earned - spent),
        expensesByCategory: categories.slice(0, 10).map((c) => ({ category: c.category, amount: formatCurrency(c._sum.amount ?? 0), share: spent > 0 ? `${Math.round(((c._sum.amount ?? 0) / spent) * 100)}%` : "0%" })),
      };
    }
    case "list_team": {
      const people = await db.employee.findMany({
        where: { companyId, ...inBranch, status: "ACTIVE" },
        orderBy: [{ department: "asc" }, { name: "asc" }],
        take: 100,
        // Never pay: that stays on the HR and Payroll pages.
        select: { name: true, position: true, department: true, branch: { select: { name: true } } },
      });
      return { note: "Active employees. Pay is not available here.", count: people.length, employees: people.map((p) => ({ name: p.name, position: p.position, department: p.department, branch: p.branch?.name ?? null })) };
    }
    default:
      return { error: `Unknown read tool: ${name}` };
  }
}
