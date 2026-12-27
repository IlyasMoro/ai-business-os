import "server-only";
import { db } from "@/lib/db";
import type { ModuleKey } from "@/lib/role-access";

/* The guided first day: what a new company fills in, in the order that makes
   the next step easiest. A step ticks itself off once the data is there. */

export type StartStep = { key: string; title: string; why: string; minutes: number; done: boolean; result?: string; skipped: boolean; actions: { label: string; href: string }[] };

/** Home shows the steps this long; the page itself stays. */
const NEW_DAYS = 30;

const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

export async function startSteps(companyId: string, can: (module: ModuleKey) => boolean): Promise<{ steps: StartStep[]; closed: boolean; isNew: boolean }> {
  const own = { where: { companyId } };
  const company = await db.company.findUniqueOrThrow({ where: { id: companyId }, select: { logoMimeType: true, startSkipped: true, startClosedAt: true, createdAt: true } });
  if (company.startClosedAt) return { steps: [], closed: true, isNew: false };
  const [products, customers, suppliers, opening, employees, people, invites, orders, invoices] = await Promise.all([
    db.product.count(own),
    db.customer.count(own),
    db.supplier.count(own),
    db.openingBalances.count(own),
    db.employee.count(own),
    db.user.count(own),
    db.teamInvite.count(own),
    db.order.count(own),
    db.invoice.count(own),
  ]);
  const skipped = new Set(company.startSkipped);
  const all: (Omit<StartStep, "skipped"> & { module?: ModuleKey })[] = [
    { key: "logo", title: "Add your logo", why: "It goes on your invoices, quotes and payslips.", minutes: 1, done: Boolean(company.logoMimeType), actions: [{ label: "Add the logo", href: "/dashboard/settings" }] },
    { key: "products", module: "inventory", title: "Bring in your products", why: "Import the list from your old system or a spreadsheet, with prices and stock.", minutes: 10, done: products > 0, result: many(products, "product"), actions: [{ label: "Import a list", href: "/dashboard/inventory/import?from=start" }, { label: "Add one by hand", href: "/dashboard/inventory/new" }] },
    { key: "customers", module: "crm", title: "Bring in your customers", why: "Then an order or an invoice is two clicks.", minutes: 5, done: customers > 0, result: many(customers, "customer"), actions: [{ label: "Import a list", href: "/dashboard/crm/import?from=start" }, { label: "Add one by hand", href: "/dashboard/crm/new" }] },
    { key: "suppliers", module: "procurement", title: "Add your suppliers", why: "AIBOS then knows who to order from and what you owe them.", minutes: 3, done: suppliers > 0, result: many(suppliers, "supplier"), actions: [{ label: "Add suppliers", href: "/dashboard/procurement/suppliers" }] },
    { key: "opening", module: "accounting", title: "Fill in what you have and owe", why: "The money in the bank, loans and equipment on the day you start. Your balance sheet needs it to be right.", minutes: 5, done: opening > 0, actions: [{ label: "Fill in the balances", href: "/dashboard/accounting/statements/setup?from=start" }] },
    { key: "staff", module: "hr", title: "Add your employees", why: "For leave, payslips and the SARS forms.", minutes: 5, done: employees > 0, result: many(employees, "employee"), actions: [{ label: "Add an employee", href: "/dashboard/hr/new" }] },
    { key: "team", title: "Invite the people you work with", why: "Everyone gets their own sign in, and you choose what they can open.", minutes: 2, done: people > 1 || invites > 0, actions: [{ label: "Invite someone", href: "/dashboard/team" }] },
    { key: "sale", title: "Make your first sale", why: "An order takes the goods out of stock, an invoice asks for the money.", minutes: 2, done: orders + invoices > 0, actions: [...(can("sales") ? [{ label: "New order", href: "/dashboard/sales/new" }] : []), ...(can("invoicing") ? [{ label: "New invoice", href: "/dashboard/invoicing/new" }] : [])] },
  ];
  return { closed: false, isNew: Date.now() - company.createdAt.getTime() < NEW_DAYS * 86_400_000, steps: all.filter((s) => (!s.module || can(s.module)) && s.actions.length > 0).map(({ module: _module, ...s }) => ({ ...s, skipped: !s.done && skipped.has(s.key) })) };
}
