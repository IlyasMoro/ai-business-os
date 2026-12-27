/* The checks behind Fraud watch. Pure: lib/fraud-scan.ts supplies the
   records, so every rule can be tested. A finding is a question for the
   owner, never an accusation, so each says what was seen and why it matters.
   `key` makes a finding appear once, however often the check runs. */

import { formatCurrency } from "@/lib/utils";

export type Level = "HIGH" | "MEDIUM" | "LOW";
export type Finding = {
  rule: string;
  key: string;
  level: Level;
  title: string;
  detail: string;
  href?: string;
  amount?: number;
  userId?: string | null;
  userName?: string | null;
};

type Json = Record<string, unknown> | null;
/** One line of the audit log. */
export type Change = {
  id: number;
  at: Date;
  userId: string | null;
  userName: string | null;
  ip: string | null;
  device: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  label: string | null;
  before: Json;
  after: Json;
};

export type FraudInput = {
  now: Date;
  changes: Change[];
  expenses: { id: string; category: string; amount: number; description: string | null; date: Date; createdBySystem: boolean }[];
  purchaseOrders: { id: string; poNumber: string; status: string; total: number; createdAt: Date; receivedAt: Date | null; supplier: { id: string; name: string; createdAt: Date } }[];
  sales: { orderId: string; orderNumber: string; at: Date; cancelled: boolean; lines: { productId: string; product: string; quantity: number; unitPrice: number; cost: number }[] }[];
  writeOffs: { id: string; at: Date; userId: string | null; userName: string | null; product: string; value: number; reason: string | null }[];
  stockValue: number;
  payItems: { id: string; runId: string; run: string; paid: boolean; paidAt: Date | null; start: Date; end: Date; gross: number; employee: { id: string; name: string; email: string | null; salary: number; active: boolean } }[];
  employees: { id: string; name: string; email: string | null; active: boolean }[];
  creditNotes: { id: string; creditNumber: string; amount: number; at: Date; userId: string | null; userName: string | null; invoiceId: string; invoiceNumber: string; paymentUserIds: string[] }[];
  bills: { id: string; billNumber: string; reference: string | null; total: number; issued: Date; supplier: { id: string; name: string }; order: { poNumber: string; total: number } | null }[];
  bank: BankPicture;
  people: number;
  hours: { start: number; end: number };
};

/** What the imported bank statements say. Quiet until they are imported and matched. */
export type BankPicture = {
  /** Days the statements cover; null when nothing was matched yet. */
  covered: { from: Date; to: Date } | null;
  /** Payments from customers recorded as paid into the bank, but on no bank line. */
  missingIn: { id: string; amount: number; date: Date; invoiceId: string; invoiceNumber: string; userId: string | null; userName: string | null }[];
  /** Lines nobody explained yet. */
  open: { id: string; date: Date; amount: number; description: string; importedAt: Date }[];
};

const DAY = 86_400_000;
const HOUR = 3_600_000;
const rand = (n: number) => formatCurrency(n);
const num = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);
const day = (d: Date) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Africa/Johannesburg" });
const clock = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Johannesburg" });
const hourOf = (d: Date) => Number(d.toLocaleString("en-GB", { hour: "2-digit", hour12: false, timeZone: "Africa/Johannesburg" })) % 24;
const dateKey = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
const by = (c: { userName: string | null }) => c.userName ?? "Someone";
const plain = (s: string | null | undefined) => (s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function groupBy<T>(items: T[], key: (t: T) => string | null): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const i of items) {
    const k = key(i);
    if (k !== null) m.set(k, [...(m.get(k) ?? []), i]);
  }
  return m;
}

/** Most items by one key within any window of `ms`. Items in time order. */
function busiest<T extends { at: Date }>(items: T[], ms: number): T[] {
  let best: T[] = [];
  let from = 0;
  items.forEach((item, to) => {
    while (item.at.getTime() - items[from].at.getTime() > ms) from++;
    if (to - from + 1 > best.length) best = items.slice(from, to + 1);
  });
  return best;
}

function median(sorted: number[]): number {
  const m = sorted.length >> 1;
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}

/* ---------- Paying twice ---------- */

export function doubleExpenses({ expenses }: FraudInput): Finding[] {
  const out: Finding[] = [];
  // Money booked by an invoice, a delivery or payroll can't be entered twice by hand.
  const manual = expenses.filter((e) => !e.createdBySystem && e.amount >= 50).sort((a, b) => a.date.getTime() - b.date.getTime());
  for (const list of groupBy(manual, (e) => `${plain(e.category)}|${e.amount.toFixed(2)}`).values()) {
    for (let i = 1; i < list.length; i++) {
      const [a, b] = [list[i - 1], list[i]];
      // Two different descriptions are two different things.
      if (b.date.getTime() - a.date.getTime() > 3 * DAY || (a.description && b.description && plain(a.description) !== plain(b.description))) continue;
      out.push({
        rule: "double-expense",
        key: `double-expense:${b.id}`,
        level: "HIGH",
        title: `${rand(b.amount)} for ${b.category} may be booked twice`,
        detail: `The same amount and category is entered on ${day(a.date)} and on ${day(b.date)}.`,
        href: `/dashboard/accounting/${b.id}`,
        amount: b.amount,
      });
    }
  }
  return out;
}

export function doublePurchases({ purchaseOrders }: FraudInput): Finding[] {
  const out: Finding[] = [];
  const live = purchaseOrders.filter((p) => p.status !== "CANCELLED" && p.total > 0).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  for (const list of groupBy(live, (p) => `${p.supplier.id}|${p.total.toFixed(2)}`).values()) {
    for (let i = 1; i < list.length; i++) {
      if (list[i].createdAt.getTime() - list[i - 1].createdAt.getTime() > 7 * DAY) continue;
      out.push({
        rule: "double-purchase",
        key: `double-purchase:${list[i].id}`,
        level: "MEDIUM",
        title: `${list[i].poNumber} looks the same as ${list[i - 1].poNumber}`,
        detail: `Both are for ${rand(list[i].total)} at ${list[i].supplier.name}, within a week.`,
        href: `/dashboard/procurement/${list[i].id}`,
        amount: list[i].total,
      });
    }
  }
  return out;
}

/** An expense far outside what this category usually costs. The middle value
 * and the usual distance from it, so one old outlier can't hide a new one. */
export function unusualExpenses({ expenses, now }: FraudInput): Finding[] {
  const out: Finding[] = [];
  for (const list of groupBy(expenses.filter((e) => !e.createdBySystem), (e) => plain(e.category)).values()) {
    if (list.length < 8) continue;
    const mid = median(list.map((e) => e.amount).sort((a, b) => a - b));
    const spread = median(list.map((e) => Math.abs(e.amount - mid)).sort((a, b) => a - b));
    for (const e of list) {
      if (now.getTime() - e.date.getTime() > 60 * DAY || e.amount < 500 || e.amount < 3 * mid || e.amount < mid + 6 * spread) continue;
      out.push({
        rule: "unusual-expense",
        key: `unusual-expense:${e.id}`,
        level: "MEDIUM",
        title: `${rand(e.amount)} is a lot for ${e.category}`,
        detail: `This category is usually around ${rand(mid)}. This one is from ${day(e.date)}.`,
        href: `/dashboard/accounting/${e.id}`,
        amount: e.amount,
      });
    }
  }
  return out;
}

/* ---------- Selling too cheap ---------- */

export function belowCost({ sales, now }: FraudInput): Finding[] {
  return sales.flatMap((s) => {
    // Later on, today's cost says nothing about what it cost back then.
    if (s.cancelled || now.getTime() - s.at.getTime() > 14 * DAY) return [];
    const lines = s.lines.filter((l) => l.cost > 0 && l.unitPrice < l.cost * 0.98);
    const loss = lines.reduce((sum, l) => sum + (l.cost - l.unitPrice) * l.quantity, 0);
    if (loss < 50) return [];
    return [
      {
        rule: "below-cost",
        key: `below-cost:${s.orderId}`,
        level: loss >= 1000 ? ("HIGH" as const) : ("MEDIUM" as const),
        title: `${s.orderNumber} was sold below cost`,
        detail: `${lines.map((l) => l.product).slice(0, 3).join(", ")}${lines.length > 3 ? " and more" : ""}: ${rand(loss)} less than you paid for it.`,
        href: `/dashboard/sales/${s.orderId}`,
        amount: loss,
      },
    ];
  });
}

/** Price down, a sale, price back up: a discount nobody was told about. */
export function priceDip({ changes, sales }: FraudInput): Finding[] {
  const out: Finding[] = [];
  const prices = changes.filter((c) => c.entity === "Product" && c.action === "UPDATE" && c.after && "unitPrice" in c.after);
  for (const list of groupBy(prices, (c) => c.entityId).values()) {
    for (let i = 0; i < list.length - 1; i++) {
      const [down, up] = [list[i], list[i + 1]];
      const [was, low, back] = [num(down.before?.unitPrice), num(down.after?.unitPrice), num(up.after?.unitPrice)];
      if (low > was * 0.95 || back < was * 0.98 || up.at.getTime() - down.at.getTime() > 2 * DAY) continue;
      const sold = sales.filter((s) => !s.cancelled && s.at >= down.at && s.at <= up.at).flatMap((s) => s.lines.filter((l) => l.productId === down.entityId && l.unitPrice < was * 0.95).map((l) => ({ ...l, s })));
      if (sold.length === 0) continue;
      const loss = sold.reduce((sum, l) => sum + (was - l.unitPrice) * l.quantity, 0);
      out.push({
        rule: "price-dip",
        key: `price-dip:${down.id}`,
        level: "HIGH",
        title: `The price of ${down.label ?? "a product"} went down for one sale and back up`,
        detail: `${by(down)} changed it from ${rand(was)} to ${rand(low)} on ${day(down.at)} at ${clock(down.at)}, ${sold[0].s.orderNumber} was sold, and it went back to ${rand(back)}. Difference: ${rand(loss)}.`,
        href: `/dashboard/sales/${sold[0].s.orderId}`,
        amount: loss,
        userId: down.userId,
        userName: down.userName,
      });
    }
  }
  return out;
}

/* ---------- Money and invoices changed afterwards ---------- */

export function changedAfterwards({ changes }: FraudInput): Finding[] {
  const out: Finding[] = [];
  const recordedBy = new Map(changes.filter((c) => c.entity === "InvoicePayment" && c.action === "CREATE").map((c) => [c.entityId, c.userId]));
  for (const c of changes) {
    if (c.entity === "Invoice" && c.action === "DELETE" && c.before?.status && c.before.status !== "DRAFT") {
      out.push({
        rule: "invoice-deleted",
        key: `invoice-deleted:${c.id}`,
        level: "HIGH",
        title: `${c.label ?? "An invoice"} was deleted after it was sent`,
        detail: `${by(c)} deleted it on ${day(c.at)} at ${clock(c.at)}. It was for ${rand(num(c.before.totalAmount))}.`,
        amount: num(c.before.totalAmount),
        userId: c.userId,
        userName: c.userName,
      });
    }
    if (c.entity === "InvoicePayment" && c.action === "DELETE") {
      const own = c.userId !== null && recordedBy.get(c.entityId) === c.userId;
      out.push({
        rule: "payment-removed",
        key: `payment-removed:${c.id}`,
        level: own ? "HIGH" : "MEDIUM",
        title: `A payment of ${rand(num(c.before?.amount))} was taken back out`,
        detail: `${by(c)} removed it on ${day(c.at)} at ${clock(c.at)}${own ? ", after recording it themselves" : ""}. Check that the money really didn't arrive.`,
        href: typeof c.before?.invoiceId === "string" ? `/dashboard/invoicing/${c.before.invoiceId}` : undefined,
        amount: num(c.before?.amount),
        userId: c.userId,
        userName: c.userName,
      });
    }
    if (c.entity === "Transaction" && c.action === "CREATE" && c.after?.date && c.after.type === "EXPENSE" && c.userId) {
      const back = c.at.getTime() - new Date(`${String(c.after.date).replace(/Z$/, "")}Z`).getTime();
      if (back > 45 * DAY && num(c.after.amount) >= 500) {
        out.push({
          rule: "backdated",
          key: `backdated:${c.entityId}`,
          level: "LOW",
          title: `An expense of ${rand(num(c.after.amount))} was entered ${Math.round(back / DAY)} days late`,
          detail: `${by(c)} added it on ${day(c.at)}, dated ${day(new Date(c.at.getTime() - back))}. Old months should no longer change.`,
          href: `/dashboard/accounting/${c.entityId}`,
          amount: num(c.after.amount),
          userId: c.userId,
          userName: c.userName,
        });
      }
    }
  }
  return out;
}

/** The person who takes the money also lowers the bill. */
export function ownCreditNotes({ creditNotes, people }: FraudInput): Finding[] {
  if (people < 2) return [];
  return creditNotes
    .filter((n) => n.userId && n.amount >= 100 && n.paymentUserIds.includes(n.userId))
    .map((n) => ({
      rule: "own-credit",
      key: `own-credit:${n.id}`,
      level: "MEDIUM" as const,
      title: `${n.creditNumber} was given by the person who took the payment`,
      detail: `${by(n)} recorded money on ${n.invoiceNumber} and also credited ${rand(n.amount)}. Ask the customer to confirm both.`,
      href: `/dashboard/invoicing/${n.invoiceId}`,
      amount: n.amount,
      userId: n.userId,
      userName: n.userName,
    }));
}

/* ---------- Stock ---------- */

export function stockLosses({ writeOffs, stockValue }: FraudInput): Finding[] {
  const out: Finding[] = [];
  const limit = Math.max(1000, stockValue * 0.01);
  for (const [user, list] of groupBy(writeOffs, (w) => w.userId)) {
    // One finding per person per week, so each week is looked at once.
    for (const [week, items] of groupBy(list, (w) => String(Math.floor(w.at.getTime() / (7 * DAY))))) {
      const total = items.reduce((s, w) => s + w.value, 0);
      if (total < limit) continue;
      const worst = [...items].sort((a, b) => b.value - a.value)[0];
      out.push({
        rule: "stock-loss",
        key: `stock-loss:${user}:${week}`,
        level: total >= limit * 3 ? "HIGH" : "MEDIUM",
        title: `${by(items[0])} wrote off ${rand(total)} of stock in one week`,
        detail: `${items.length} ${items.length === 1 ? "correction" : "corrections"}, the biggest on ${worst.product} (${rand(worst.value)}). Count those products again with a second person.`,
        href: "/dashboard/inventory",
        amount: total,
        userId: user,
        userName: items[0].userName,
      });
    }
  }
  return out;
}

/* ---------- Payroll ---------- */

export function payrollProblems({ payItems, employees, changes, people }: FraudInput): Finding[] {
  const out: Finding[] = [];
  for (const p of payItems) {
    const href = `/dashboard/payroll/${p.runId}`;
    if (!p.employee.active) {
      out.push({ rule: "ghost", key: `ghost:${p.id}`, level: "HIGH", title: `${p.employee.name} no longer works here but is on a pay run`, detail: `${rand(p.gross)} in the run ${p.run}.`, href, amount: p.gross });
    }
    if (p.employee.salary > 0 && p.gross > p.employee.salary * 1.25) {
      out.push({
        rule: "overpaid",
        key: `overpaid:${p.id}:${p.gross}`,
        level: p.gross > p.employee.salary * 1.75 ? "HIGH" : "MEDIUM",
        title: `${p.employee.name} gets ${rand(p.gross - p.employee.salary)} more than the salary`,
        detail: `${rand(p.gross)} in the run ${p.run}, while the salary is ${rand(p.employee.salary)}. Fine for a bonus or overtime, if you know about it.`,
        href,
        amount: p.gross - p.employee.salary,
      });
    }
  }
  // The same person in two runs for the same days.
  for (const list of groupBy(payItems, (p) => p.employee.id).values()) {
    const sorted = [...list].sort((a, b) => a.start.getTime() - b.start.getTime());
    for (let i = 1; i < sorted.length; i++) {
      const [a, b] = [sorted[i - 1], sorted[i]];
      if (b.start > a.end) continue;
      const same = a.runId === b.runId;
      out.push({
        rule: "paid-twice",
        key: `paid-twice:${[a.id, b.id].sort().join(":")}`,
        level: "HIGH",
        title: `${b.employee.name} is paid twice ${same ? "in one run" : "for the same days"}`,
        detail: same ? `${rand(a.gross)} and ${rand(b.gross)} in the run ${a.run}.` : `In the runs ${a.run} and ${b.run}.`,
        href: `/dashboard/payroll/${b.runId}`,
        amount: b.gross,
      });
    }
  }
  // Two employees who may be one person.
  const active = employees.filter((e) => e.active);
  for (const same of [groupBy(active, (e) => plain(e.name) || null), groupBy(active, (e) => e.email?.trim().toLowerCase() || null)]) {
    for (const list of same.values()) {
      if (list.length < 2) continue;
      const ids = list.map((e) => e.id).sort();
      if (out.some((f) => f.key === `double-employee:${ids.join(":")}`)) continue;
      out.push({ rule: "double-employee", key: `double-employee:${ids.join(":")}`, level: "MEDIUM", title: `${list.length} employees may be the same person`, detail: `${list.map((e) => e.name).join(" and ")} share a name or an email address.`, href: `/dashboard/hr/${ids[0]}` });
    }
  }
  for (const c of changes) {
    if (c.entity !== "Employee" || c.action !== "UPDATE" || !c.after || !("salary" in c.after)) continue;
    const [was, now] = [num(c.before?.salary), num(c.after.salary)];
    if (was > 0 && now > was * 1.2) {
      out.push({
        rule: "salary-raised",
        key: `salary-raised:${c.id}`,
        level: now > was * 1.5 ? "HIGH" : "MEDIUM",
        title: `${c.label ?? "Someone"}'s salary went up by ${Math.round((now / was - 1) * 100)}%`,
        detail: `${by(c)} changed it from ${rand(was)} to ${rand(now)} on ${day(c.at)}.`,
        href: `/dashboard/hr/${c.entityId}`,
        amount: now - was,
        userId: c.userId,
        userName: c.userName,
      });
    }
  }
  // One pair of hands from hiring to paying.
  if (people >= 2) {
    const hired = new Map(changes.filter((c) => c.entity === "Employee" && c.action === "CREATE" && c.userId).map((c) => [c.entityId, c]));
    const paidBy = new Map(changes.filter((c) => c.entity === "PayrollRun" && c.after?.status === "PAID").map((c) => [c.entityId, c]));
    const own = payItems.flatMap((p) => {
      const [h, paid] = [hired.get(p.employee.id), paidBy.get(p.runId)];
      return h && paid && p.paid && h.userId === paid.userId && paid.at.getTime() - h.at.getTime() < 40 * DAY ? [{ p, h, paid }] : [];
    });
    for (const list of groupBy(own, (o) => o.p.runId).values()) {
      const { p, h, paid } = list[0];
      const total = list.reduce((sum, o) => sum + o.p.gross, 0);
      out.push({
        rule: "hired-and-paid",
        key: `hired-and-paid:${p.runId}`,
        level: "MEDIUM",
        title: `${by(h)} added ${list.length === 1 ? p.employee.name : `${list.length} new employees`} and also paid them`,
        detail: `Paid on ${day(paid.at)} in the run ${p.run}, ${rand(total)} together. Have someone else confirm ${list.length === 1 ? "this person works" : "these people work"} here.`,
        href: `/dashboard/payroll/${p.runId}`,
        amount: total,
        userId: h.userId,
        userName: h.userName,
      });
    }
  }
  return dedupe(out);
}

/* ---------- Buying ---------- */

export function buyingProblems({ purchaseOrders, changes, people }: FraudInput): Finding[] {
  const out: Finding[] = [];
  const made = new Map(changes.filter((c) => c.entity === "PurchaseOrder" && c.action === "CREATE" && c.userId).map((c) => [c.entityId, c]));
  const received = new Map(changes.filter((c) => c.entity === "PurchaseOrder" && c.after?.status === "RECEIVED" && c.userId).map((c) => [c.entityId, c]));
  const alone: { p: FraudInput["purchaseOrders"][number]; m: Change; got: Change }[] = [];
  for (const p of purchaseOrders) {
    if (p.status !== "RECEIVED") continue;
    const [m, got] = [made.get(p.id), received.get(p.id)];
    if (people >= 2 && p.total >= 5000 && m && got && m.userId === got.userId) alone.push({ p, m, got });
    if (p.total >= 10_000 && p.receivedAt && p.receivedAt >= p.supplier.createdAt && p.receivedAt.getTime() - p.supplier.createdAt.getTime() < 3 * DAY) {
      out.push({
        rule: "new-supplier",
        key: `new-supplier:${p.id}`,
        level: "MEDIUM",
        title: `${rand(p.total)} went to a supplier added days before`,
        detail: `${p.supplier.name} was added on ${day(p.supplier.createdAt)} and ${p.poNumber} was received on ${day(p.receivedAt)}. Check that the supplier is real before paying.`,
        href: `/dashboard/procurement/${p.id}`,
        amount: p.total,
        userId: m?.userId,
        userName: m?.userName,
      });
    }
  }
  // Common in a small team, so one line per person per month.
  for (const [key, list] of groupBy(alone, (a) => `${a.m.userId}:${dateKey(a.got.at).slice(0, 7)}`)) {
    const total = list.reduce((sum, a) => sum + a.p.total, 0);
    out.push({
      rule: "own-receipt",
      key: `own-receipt:${key}`,
      level: "LOW",
      title: `${by(list[0].m)} ordered and received ${list.length === 1 ? list[0].p.poNumber : `${list.length} big orders`} alone`,
      detail: `${rand(total)} in ${list[0].got.at.toLocaleDateString("en-GB", { month: "long", timeZone: "Africa/Johannesburg" })}. A second person should count what really arrives. You can make that a rule under Protection.`,
      href: `/dashboard/procurement/${list[0].p.id}`,
      amount: total,
      userId: list[0].m.userId,
      userName: list[0].m.userName,
    });
  }
  return out;
}

/* ---------- Supplier bills ---------- */

export function billProblems({ bills }: FraudInput): Finding[] {
  const out: Finding[] = [];
  const href = (id: string) => `/dashboard/accounting/bills/${id}`;
  for (const b of bills) {
    const over = b.order ? b.total - b.order.total : 0;
    if (b.order && over >= 50 && b.total > b.order.total * 1.02) {
      out.push({
        rule: "bill-over-order",
        key: `bill-over-order:${b.id}:${b.total}`,
        level: over >= 1000 || b.total > b.order.total * 1.2 ? "HIGH" : "MEDIUM",
        title: `${b.billNumber} is ${rand(over)} higher than the order`,
        detail: `${b.supplier.name} bills ${rand(b.total)}, while ${b.order.poNumber} was for ${rand(b.order.total)}. Ask why before you pay.`,
        href: href(b.id),
        amount: over,
      });
    }
  }
  for (const list of groupBy([...bills].sort((a, b) => a.issued.getTime() - b.issued.getTime()), (b) => `${b.supplier.id}|${b.total.toFixed(2)}`).values()) {
    for (let i = 1; i < list.length; i++) {
      const [a, b] = [list[i - 1], list[i]];
      // Two orders, or two invoice numbers, are two bills. Rent comes every month.
      if (b.issued.getTime() - a.issued.getTime() > 20 * DAY || (a.order && b.order) || (a.reference && b.reference)) continue;
      out.push({
        rule: "double-bill",
        key: `double-bill:${b.id}`,
        level: "HIGH",
        title: `${b.billNumber} may be the same bill as ${a.billNumber}`,
        detail: `Both are ${rand(b.total)} from ${b.supplier.name}, on ${day(a.issued)} and ${day(b.issued)}. Fill in the supplier's invoice number on both to tell them apart.`,
        href: href(b.id),
        amount: b.total,
      });
    }
  }
  return out;
}

/* ---------- Against the bank statement ---------- */

export function bankProblems({ bank, now }: FraudInput): Finding[] {
  if (!bank.covered) return [];
  const { from, to } = bank.covered;
  const out: Finding[] = [];
  const cents = (n: number) => Math.round(Math.abs(n) * 100);
  const waitingIn = new Set(bank.open.filter((l) => l.amount > 0).map((l) => cents(l.amount)));
  for (const p of bank.missingIn) {
    // A payment can take days to arrive, and an open line of the same amount
    // only has to be matched.
    if (p.date < from || p.date.getTime() > to.getTime() - 5 * DAY || waitingIn.has(cents(p.amount))) continue;
    out.push({
      rule: "not-on-bank",
      key: `not-on-bank:${p.id}`,
      level: p.amount >= 1000 ? "HIGH" : "MEDIUM",
      title: `${rand(p.amount)} for ${p.invoiceNumber} never reached the bank`,
      detail: `${by(p)} recorded it as paid into the bank on ${day(p.date)}, but it is not on your bank statement. Ask the customer for proof of payment.`,
      href: `/dashboard/invoicing/${p.invoiceId}`,
      amount: p.amount,
      userId: p.userId,
      userName: p.userName,
    });
  }
  for (const l of bank.open) {
    if (l.amount > -500 || now.getTime() - l.importedAt.getTime() < 7 * DAY) continue;
    out.push({
      rule: "unknown-money-out",
      key: `unknown-money-out:${l.id}`,
      level: l.amount <= -5000 ? "HIGH" : "MEDIUM",
      title: `${rand(-l.amount)} left the bank and nobody said what for`,
      detail: `"${l.description.slice(0, 80)}" on ${day(l.date)}. It has been open for more than a week.`,
      href: "/dashboard/accounting/bank",
      amount: -l.amount,
    });
  }
  return out;
}

/** Changing where someone's pay goes is how salaries get stolen. */
export function payAccountChanged({ changes }: FraudInput): Finding[] {
  return changes
    .filter((c) => c.entity === "EmployeeTaxInfo" && c.action === "UPDATE" && c.before?.bankAccount && c.after && "bankAccount" in c.after)
    .map((c) => ({
      rule: "pay-account",
      key: `pay-account:${c.id}`,
      level: "MEDIUM" as const,
      title: `The bank account of ${c.label ?? "an employee"} was changed`,
      detail: `${by(c)} did this on ${day(c.at)} at ${clock(c.at)}. Ask the employee in person before the next pay day.`,
      href: "/dashboard/hr",
      userId: c.userId,
      userName: c.userName,
    }));
}

/* ---------- People and sign ins ---------- */

const MONEY = new Set(["Transaction", "InvoicePayment", "CreditNote", "PayrollRun", "PayrollItem", "Employee", "EmployeeTaxInfo", "Supplier", "SupplierBill", "BillPayment", "SarsPayment", "User"]);

export function unusualBehaviour({ changes, hours }: FraudInput): Finding[] {
  const out: Finding[] = [];
  const work = changes.filter((c) => c.userId);
  const outside = (d: Date) => {
    const h = hourOf(d);
    return hours.start < hours.end ? h < hours.start || h >= hours.end : h < hours.start && h >= hours.end;
  };

  for (const [user, list] of groupBy(work, (c) => c.userId)) {
    const person = { userId: user, userName: list[0].userName };
    const name = by(list[0]);

    const nights = groupBy(list.filter((c) => MONEY.has(c.entity) && !c.action.startsWith("LOGIN") && outside(c.at)), (c) => dateKey(c.at));
    for (const [date, items] of nights) {
      if (items.length < 3) continue;
      out.push({ rule: "night-work", key: `night-work:${user}:${date}`, level: "LOW", title: `${name} changed money records at ${clock(items[0].at)}`, detail: `${items.length} changes on ${day(items[0].at)}, outside your working hours.`, href: `/dashboard/security/log?user=${user}&day=${date}`, ...person });
    }

    // Deleting a record takes its lines along, so only whole records count.
    const gone = busiest(list.filter((c) => c.action === "DELETE" && !/Item$/.test(c.entity)), HOUR);
    if (gone.length >= 10) {
      out.push({ rule: "mass-delete", key: `mass-delete:${user}:${dateKey(gone[0].at)}`, level: "HIGH", title: `${name} deleted ${gone.length} records within an hour`, detail: `On ${day(gone[0].at)} from ${clock(gone[0].at)}. The audit log still has what was in them.`, href: `/dashboard/security/log?user=${user}&action=DELETE&day=${dateKey(gone[0].at)}`, ...person });
    }

    const taken = busiest(list.filter((c) => c.action === "EXPORT"), HOUR);
    if (taken.length >= 4) {
      out.push({ rule: "mass-export", key: `mass-export:${user}:${dateKey(taken[0].at)}`, level: "MEDIUM", title: `${name} downloaded ${taken.length} lists within an hour`, detail: `${[...new Set(taken.map((t) => t.label))].join(", ")}, on ${day(taken[0].at)}. People who are leaving sometimes take customer lists along.`, href: `/dashboard/security/log?user=${user}&action=EXPORT`, ...person });
    }

    const logins = list.filter((c) => c.action === "LOGIN");
    logins.forEach((login, i) => {
      const earlier = logins.slice(0, i);
      if (earlier.length < 3 || earlier.some((e) => e.device === login.device || (e.ip && e.ip === login.ip))) return;
      const next = list.filter((c) => MONEY.has(c.entity) && !c.action.startsWith("LOGIN") && c.at > login.at && c.at.getTime() - login.at.getTime() < HOUR);
      if (next.length === 0) return;
      out.push({ rule: "new-device", key: `new-device:${login.id}`, level: "HIGH", title: `${name} signed in from a new place and changed money records`, detail: `${login.device ?? "An unknown device"}, on ${day(login.at)} at ${clock(login.at)}, then ${next.length} ${next.length === 1 ? "change" : "changes"}. Ask ${name} if this was them; if not, change the password.`, href: `/dashboard/security/log?user=${user}&day=${dateKey(login.at)}`, ...person });
    });
    const misses = list.filter((c) => c.action === "LOGIN_FAILED" || c.action === "LOGIN_LOCKED");
    for (const login of logins) {
      const tries = misses.filter((m) => m.at < login.at && login.at.getTime() - m.at.getTime() < HOUR);
      if (tries.length >= 4 && tries.some((t) => t.ip !== login.ip || t.device !== login.device || tries.length >= 5)) {
        out.push({ rule: "guessed", key: `guessed:${login.id}`, level: "HIGH", title: `Someone got into ${name}'s account after ${tries.length} wrong passwords`, detail: `On ${day(login.at)} at ${clock(login.at)}, ${login.device ?? "unknown device"}. It may be ${name}; if not, change the password now.`, href: `/dashboard/security/log?user=${user}&day=${dateKey(login.at)}`, ...person });
      }
    }
  }

  for (const c of changes) {
    if (c.entity !== "User" || c.action !== "UPDATE") continue;
    if (c.after?.role && c.after.role !== "EMPLOYEE" && c.before?.role !== "OWNER") {
      out.push({ rule: "more-power", key: `more-power:${c.id}`, level: "MEDIUM", title: `${c.label ?? "Someone"} is now ${c.after.role === "OWNER" ? "an owner" : "an admin"}`, detail: `${by(c)} changed this on ${day(c.at)} at ${clock(c.at)}.`, href: "/dashboard/team", userId: c.userId, userName: c.userName });
    }
    if (c.before?.twoFactorEnabledAt && c.after && "twoFactorEnabledAt" in c.after && !c.after.twoFactorEnabledAt) {
      out.push({ rule: "two-step-off", key: `two-step-off:${c.id}`, level: "MEDIUM", title: `${c.label ?? "Someone"} switched off two step sign in`, detail: `On ${day(c.at)} at ${clock(c.at)}. The account is now protected by a password only.`, href: "/dashboard/team", userId: c.userId, userName: c.userName });
    }
  }
  return out;
}

function dedupe(list: Finding[]): Finding[] {
  return [...new Map(list.map((f) => [f.key, f])).values()];
}

export const RULES = [doubleExpenses, doublePurchases, unusualExpenses, belowCost, priceDip, changedAfterwards, ownCreditNotes, stockLosses, payrollProblems, buyingProblems, billProblems, bankProblems, payAccountChanged, unusualBehaviour];

export function findFraud(input: FraudInput): Finding[] {
  const found = dedupe(RULES.flatMap((rule) => rule(input)));
  // A lowered price already tells the story of that sale below cost.
  const dips = new Set(found.filter((f) => f.rule === "price-dip").map((f) => f.href));
  return found.filter((f) => f.rule !== "below-cost" || !dips.has(f.href));
}

/* ---------- Who to look at ---------- */

const POINTS: Record<string, number> = { HIGH: 5, MEDIUM: 2, LOW: 1 };

/** People with the most open or confirmed warnings, heaviest first. A single
 * small one is normal work, so it takes a few points to be listed. */
export function riskByPerson(alerts: { userId: string | null; userName: string | null; level: string; status: string }[]) {
  const people = new Map<string, { userId: string; name: string; points: number; warnings: number }>();
  for (const a of alerts) {
    if (!a.userId || a.status === "CLEARED") continue;
    const p = people.get(a.userId) ?? { userId: a.userId, name: a.userName ?? "Someone", points: 0, warnings: 0 };
    p.points += (POINTS[a.level] ?? 1) * (a.status === "CONFIRMED" ? 2 : 1);
    p.warnings++;
    people.set(a.userId, p);
  }
  return [...people.values()].filter((p) => p.points >= 4).sort((a, b) => b.points - a.points);
}

/** The checks in plain words, for the page. */
export const CHECKS: { title: string; items: string[] }[] = [
  { title: "Money", items: ["The same expense or purchase order entered twice", "An expense far above what is normal for its category", "Payments taken back out, and sent invoices deleted", "Credit notes by the person who took the money", "Expenses added long after their date"] },
  { title: "Bills and bank", items: ["A supplier bill higher than its order", "The same bill entered twice", "Payments recorded but not on the bank statement", "Money out of the bank that nobody explained", "The bank account of an employee changed"] },
  { title: "Sales and stock", items: ["Sales below cost", "A price lowered for one sale and put back", "A lot of stock written off by one person", "Big orders at a supplier added days before", "Orders made and received by one person"] },
  { title: "Payroll", items: ["People who left but are still paid", "Someone paid twice for the same days", "Pay far above the salary, and big raises", "Two employees who may be one person", "New employees added and paid by one person"] },
  { title: "Sign ins", items: ["Wrong passwords, then a successful sign in", "A new device followed by money changes", "Money changes outside working hours", "Many records deleted or lists downloaded at once", "New admins, and two step sign in switched off"] },
];
