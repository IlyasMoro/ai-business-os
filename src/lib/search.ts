import { formatQty } from "@/lib/quantity";
import { lowStockAt } from "@/lib/stock";
import { effectiveReorderLevel } from "@/lib/stock-levels";
import "server-only";
import { db } from "@/lib/db";
import { getBranchContext } from "@/lib/branches";
import { customerScope, quoteScope } from "@/lib/crm-access";
import { hasRole, type verifySession } from "@/lib/dal";
import { balanceDue } from "@/lib/invoice-rules";
import { canOpenModule, type ModuleKey } from "@/lib/role-access";
import { nearly, parseSearch, rank, type SearchKind } from "@/lib/search-query";
import { formatCurrency, formatDate } from "@/lib/utils";

export type SearchHit = { kind: SearchKind; title: string; detail: string; href: string };
export type SearchResult = {
  hits: SearchHit[];
  /** One line above the results when a filter was understood. */
  summary: string | null;
  /** Nothing matched exactly, so these are close spellings. */
  closest: boolean;
};

const LIMIT = 5;
const MODULE: Record<SearchKind, ModuleKey> = {
  Customer: "crm",
  Product: "inventory",
  Order: "sales",
  Invoice: "invoicing",
  Quote: "quotes",
  "Purchase order": "procurement",
  Supplier: "procurement",
  Ticket: "support",
  Project: "projects",
  Employee: "hr",
};

/**
 * Records for the Ctrl K search, in the signed in company. Every kind keeps
 * its page's own rules: the modules this role opens, "own customers only",
 * a member's branch, and employees for owners and admins alone.
 */
export async function searchRecords(session: Awaited<ReturnType<typeof verifySession>>, query: string): Promise<SearchResult> {
  const text = query.trim().slice(0, 80);
  if (text.length < 2) return { hits: [], summary: null, closest: false };
  const p = parseSearch(text);
  const { companyId } = session;
  const [scope, quotes, { lockedBranchId }] = await Promise.all([customerScope(), quoteScope(), getBranchContext()]);

  // With only a kind typed ("customers"), list the latest of that kind.
  const filtered = Boolean(p.kinds || p.filter || p.from || p.min !== null || p.max !== null);
  if (!filtered && p.words.length === 0) return { hits: [], summary: null, closest: false };
  const take = filtered && p.kinds?.length === 1 ? 12 : LIMIT;
  const wants = (kind: SearchKind) => {
    if (p.kinds && !p.kinds.includes(kind)) return false;
    // A date or an amount only means something on papers with a total.
    if ((p.min !== null || p.max !== null) && !["Order", "Invoice", "Quote", "Purchase order"].includes(kind)) return false;
    if (kind === "Employee" && !hasRole(session, ["OWNER", "ADMIN"])) return false;
    return canOpenModule(session, MODULE[kind]);
  };

  const branch = lockedBranchId ? { branchId: lockedBranchId } : {};
  const ofVisible = Object.keys(scope).length ? { customer: scope } : {};
  const has = (w: string) => ({ contains: w, mode: "insensitive" as const });
  /** Every word must be somewhere in the record. */
  const all = <T,>(fields: (like: ReturnType<typeof has>, word: string) => T[]) => ({ AND: p.words.map((w) => ({ OR: fields(has(w), w) })) });
  /** "9", "inv9" and "INV0009" all find INV0009. */
  const numbered = (w: string) => {
    const m = w.match(/^([a-z]*)[-\s]?0*(\d{1,6})$/);
    return m ? { startsWith: m[1], endsWith: m[2].padStart(4, "0"), mode: "insensitive" as const } : has(w);
  };
  const created = p.from ? { createdAt: { gte: p.from, ...(p.to ? { lt: p.to } : {}) } } : {};
  const total = p.min !== null || p.max !== null ? { totalAmount: { ...(p.min !== null ? { gte: p.min } : {}), ...(p.max !== null ? { lte: p.max } : {}) } } : {};
  const none = Promise.resolve([] as never[]);
  const f = p.filter;
  const newest = { createdAt: "desc" as const };

  // Low stock is judged per branch, the same way the dashboard counts it.
  const low = f === "low" && wants("Product") ? await lowStockAt(companyId, lockedBranchId) : null;
  const lowOrder = low ? [...new Set(low.map((r) => r.productId))] : [];

  const [customers, products, orders, invoices, quoteRows, purchases, suppliers, tickets, projects, employees] = await Promise.all([
    !wants("Customer") ? none : db.customer.findMany({
      where: { companyId, ...scope, ...created, ...(f === "leads" ? { status: "LEAD" as const } : f === "active" ? { status: "ACTIVE" as const } : {}), ...all((like, w) => [{ name: like }, { company: like }, { email: like }, { phone: has(w.replace(/\D/g, "").length > 4 ? w.replace(/^0/, "") : w) }]) },
      select: { id: true, name: true, company: true, phone: true, status: true },
      take, orderBy: p.words.length ? { name: "asc" } : newest,
    }),
    !wants("Product") ? none : db.product.findMany({
      where: { companyId, ...(low ? { id: { in: lowOrder } } : {}), ...all((like) => [{ name: like }, { sku: like }, { barcode: like }]) },
      select: { id: true, name: true, sku: true, stockQty: true, unit: true, unitPrice: true },
      take, orderBy: { name: "asc" },
    }),
    !wants("Order") ? none : db.order.findMany({
      where: { companyId, ...ofVisible, ...branch, ...created, ...total, ...(f === "open" ? { status: { in: ["PENDING", "CONFIRMED"] } } : f === "pending" ? { status: "PENDING" as const } : f === "confirmed" ? { status: "CONFIRMED" as const } : f === "fulfilled" ? { status: "FULFILLED" as const } : {}), ...all((like, w) => [{ orderNumber: like }, { orderNumber: numbered(w) }, { customer: { name: like } }]) },
      select: { id: true, orderNumber: true, status: true, totalAmount: true, customer: { select: { name: true } } },
      take, orderBy: newest,
    }),
    !wants("Invoice") ? none : db.invoice.findMany({
      where: { companyId, ...ofVisible, ...branch, ...created, ...total, ...(f === "overdue" ? { status: "OVERDUE" as const } : f === "unpaid" ? { status: { in: ["SENT", "OVERDUE"] } } : f === "paid" ? { status: "PAID" as const } : f === "draft" ? { status: "DRAFT" as const } : f === "sent" ? { status: "SENT" as const } : {}), ...all((like, w) => [{ invoiceNumber: like }, { invoiceNumber: numbered(w) }, { customer: { name: like } }]) },
      select: { id: true, invoiceNumber: true, status: true, totalAmount: true, amountPaid: true, amountCredited: true, dueDate: true, customer: { select: { name: true } } },
      // The longest overdue first when that is what was asked.
      take: f === "overdue" || f === "unpaid" ? 200 : take, orderBy: f === "overdue" || f === "unpaid" ? { dueDate: "asc" } : newest,
    }),
    !wants("Quote") ? none : db.quote.findMany({
      where: { AND: [{ companyId, ...branch, ...created, ...total, ...(f === "draft" ? { status: "DRAFT" as const } : f === "sent" ? { status: "SENT" as const } : f === "accepted" ? { status: "ACCEPTED" as const } : f === "declined" ? { status: "DECLINED" as const } : {}) }, quotes, all((like, w) => [{ quoteNumber: like }, { quoteNumber: numbered(w) }, { customer: { name: like } }])] },
      select: { id: true, quoteNumber: true, status: true, totalAmount: true, customer: { select: { name: true } } },
      take, orderBy: newest,
    }),
    !wants("Purchase order") ? none : db.purchaseOrder.findMany({
      where: { companyId, ...branch, ...created, ...total, ...(f === "draft" ? { status: "DRAFT" as const } : f === "open" ? { status: "ORDERED" as const } : {}), ...all((like, w) => [{ poNumber: like }, { poNumber: numbered(w) }, { supplier: { name: like } }]) },
      select: { id: true, poNumber: true, status: true, totalAmount: true, supplier: { select: { name: true } } },
      take, orderBy: newest,
    }),
    !wants("Supplier") ? none : db.supplier.findMany({
      where: { companyId, ...created, ...all((like) => [{ name: like }, { email: like }, { phone: like }]) },
      select: { id: true, name: true, email: true, phone: true },
      take, orderBy: { name: "asc" },
    }),
    !wants("Ticket") ? none : db.ticket.findMany({
      where: { companyId, ...ofVisible, ...created, ...(f === "open" ? { status: { in: ["OPEN", "IN_PROGRESS"] } } : f === "urgent" ? { priority: "HIGH" as const, status: { in: ["OPEN", "IN_PROGRESS"] } } : {}), ...all((like) => [{ subject: like }, { customer: { name: like } }]) },
      select: { id: true, subject: true, status: true, priority: true, customer: { select: { name: true } } },
      take, orderBy: newest,
    }),
    !wants("Project") ? none : db.project.findMany({
      where: { companyId, ...created, ...(f === "active" ? { status: "ACTIVE" as const } : {}), ...all((like) => [{ name: like }, { customer: { name: like } }]) },
      select: { id: true, name: true, status: true, dueDate: true },
      take, orderBy: newest,
    }),
    !wants("Employee") ? none : db.employee.findMany({
      where: { companyId, ...branch, ...(f === "active" ? { status: "ACTIVE" as const } : {}), ...all((like) => [{ name: like }, { email: like }, { position: like }, { department: like }]) },
      select: { id: true, name: true, position: true },
      take, orderBy: { name: "asc" },
    }),
  ]);

  const word = (s: string) => (s.charAt(0) + s.slice(1).toLowerCase()).replace("_", " ");
  // "18 left", "9 kg left".
  const unit = (u: string) => (u === "EACH" ? "" : `${u.toLowerCase()} `);
  const line = (...parts: (string | null | false | undefined)[]) => parts.filter(Boolean).join(" · ");
  const groups: SearchHit[][] = [
    customers.map((c) => ({ kind: "Customer", title: c.name, detail: line(c.company !== c.name && c.company, c.phone, word(c.status)), href: `/dashboard/crm/${c.id}` })),
    products
      .sort((a, b) => lowOrder.indexOf(a.id) - lowOrder.indexOf(b.id))
      .map((x) => {
        const at = low?.find((r) => r.productId === x.id);
        const stock = at ? `${formatQty(at.quantity)} ${unit(x.unit)}left at ${at.branchName}, reorder at ${formatQty(effectiveReorderLevel(at))}` : !lockedBranchId && `${formatQty(x.stockQty)} ${unit(x.unit)}in stock`;
        return { kind: "Product", title: x.name, detail: line(stock, !at && formatCurrency(x.unitPrice), x.sku), href: `/dashboard/inventory/${x.id}` };
      }),
    orders.map((o) => ({ kind: "Order", title: o.orderNumber, detail: line(o.customer.name, formatCurrency(o.totalAmount), word(o.status)), href: `/dashboard/sales/${o.id}` })),
    invoices.slice(0, take).map((i) => ({
      kind: "Invoice",
      title: i.invoiceNumber,
      detail: line(i.customer.name, i.status === "SENT" || i.status === "OVERDUE" ? `${formatCurrency(balanceDue(i))} owed` : formatCurrency(i.totalAmount), i.status === "OVERDUE" ? `Overdue since ${formatDate(i.dueDate)}` : word(i.status)),
      href: `/dashboard/invoicing/${i.id}`,
    })),
    quoteRows.map((x) => ({ kind: "Quote", title: x.quoteNumber, detail: line(x.customer.name, formatCurrency(x.totalAmount), word(x.status)), href: `/dashboard/quotes/${x.id}` })),
    purchases.map((x) => ({ kind: "Purchase order", title: x.poNumber, detail: line(x.supplier.name, formatCurrency(x.totalAmount), word(x.status)), href: `/dashboard/procurement/${x.id}` })),
    suppliers.map((s) => ({ kind: "Supplier", title: s.name, detail: line(s.phone, s.email) || "Supplier", href: `/dashboard/procurement/suppliers/${s.id}` })),
    tickets.map((t) => ({ kind: "Ticket", title: t.subject, detail: line(t.customer.name, `${word(t.priority)} priority`, word(t.status)), href: `/dashboard/support/${t.id}` })),
    projects.map((x) => ({ kind: "Project", title: x.name, detail: line(word(x.status), x.dueDate && `Due ${formatDate(x.dueDate)}`), href: `/dashboard/projects/${x.id}` })),
    employees.map((e) => ({ kind: "Employee", title: e.name, detail: e.position ?? "Employee", href: `/dashboard/hr/${e.id}` })),
  ];

  // The kind holding the best match goes first, best match on top.
  const score = (g: SearchHit[]) => Math.min(...g.map((h) => rank(h.title, p.words)));
  const hits = groups
    .filter((g) => g.length > 0)
    .map((g) => (p.words.length ? [...g].sort((a, b) => rank(a.title, p.words) - rank(b.title, p.words)) : g))
    .sort((a, b) => score(a) - score(b))
    .flat();

  if (hits.length > 0) {
    let summary: string | null = null;
    if (f === "overdue" || f === "unpaid") {
      const owed = invoices.reduce((s, i) => s + balanceDue(i), 0);
      summary = `${invoices.length === 200 ? "200+" : invoices.length} ${f} invoice${invoices.length === 1 ? "" : "s"}, ${formatCurrency(owed)} owed`;
    }
    if (low) summary = `${lowOrder.length} product${lowOrder.length === 1 ? "" : "s"} low on stock`;
    return { hits, summary, closest: false };
  }

  // Nothing: look for close spellings among the names people search most.
  if (!p.words.some((w) => w.length >= 4)) return { hits, summary: null, closest: false };
  const names = { take: 3000, orderBy: newest };
  const [c, x, s, e] = await Promise.all([
    !wants("Customer") ? none : db.customer.findMany({ where: { companyId, ...scope }, select: { id: true, name: true, company: true, status: true }, ...names }),
    !wants("Product") ? none : db.product.findMany({ where: { companyId }, select: { id: true, name: true, sku: true }, take: 3000 }),
    !wants("Supplier") ? none : db.supplier.findMany({ where: { companyId }, select: { id: true, name: true, email: true }, ...names }),
    !wants("Employee") ? none : db.employee.findMany({ where: { companyId, ...branch }, select: { id: true, name: true, position: true }, take: 3000 }),
  ]);
  const close = (name: string) => p.words.every((w) => nearly(w, name));
  const closest: SearchHit[] = [
    ...c.filter((r) => close(`${r.name} ${r.company ?? ""}`)).map((r) => ({ kind: "Customer" as const, title: r.name, detail: line(r.company !== r.name && r.company, word(r.status)), href: `/dashboard/crm/${r.id}` })),
    ...x.filter((r) => close(r.name)).map((r) => ({ kind: "Product" as const, title: r.name, detail: r.sku, href: `/dashboard/inventory/${r.id}` })),
    ...s.filter((r) => close(r.name)).map((r) => ({ kind: "Supplier" as const, title: r.name, detail: r.email ?? "Supplier", href: `/dashboard/procurement/suppliers/${r.id}` })),
    ...e.filter((r) => close(r.name)).map((r) => ({ kind: "Employee" as const, title: r.name, detail: r.position ?? "Employee", href: `/dashboard/hr/${r.id}` })),
  ].slice(0, 8);
  return { hits: closest, summary: null, closest: closest.length > 0 };
}
