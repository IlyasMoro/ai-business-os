/* The company's books in double entry, worked out from the records people
   already keep: invoices, payments, bills, stock movements, payroll. Every
   entry below has equal debits and credits, so the trial balance always
   agrees and the balance sheet always balances. Nothing is typed twice and
   nothing can go out of step. Pure; lib/ledger-data.ts loads the records.

   Amounts are debit positive, credit negative. */

export type Group = "asset" | "liability" | "equity" | "income" | "cogs" | "expense";
export type Account = { key: string; code: string; name: string; group: Group };

export const ACCOUNTS = {
  bank: { code: "1000", name: "Bank and cash", group: "asset" },
  debtors: { code: "1100", name: "Customers who owe you", group: "asset" },
  stock: { code: "1200", name: "Stock", group: "asset" },
  transit: { code: "1210", name: "Stock between branches", group: "asset" },
  equipment: { code: "1500", name: "Equipment and vehicles", group: "asset" },
  otherAssets: { code: "1900", name: "Other things you own", group: "asset" },
  creditors: { code: "2000", name: "Suppliers you owe", group: "liability" },
  vat: { code: "2100", name: "VAT owed to SARS", group: "liability" },
  payrollTax: { code: "2200", name: "PAYE, UIF and SDL owed to SARS", group: "liability" },
  loans: { code: "2500", name: "Loans", group: "liability" },
  otherOwed: { code: "2900", name: "Other money you owe", group: "liability" },
  owner: { code: "3000", name: "Money from and to the owner", group: "equity" },
  opening: { code: "3100", name: "Opening balances", group: "equity" },
  sales: { code: "4000", name: "Sales", group: "income" },
  refunds: { code: "4100", name: "Refunds to customers", group: "income" },
  cogs: { code: "5000", name: "Cost of goods sold", group: "cogs" },
  stockLoss: { code: "5100", name: "Stock losses and counts", group: "cogs" },
  stockPrice: { code: "5200", name: "Changes in stock cost", group: "cogs" },
  wages: { code: "6000", name: "Wages", group: "expense" },
  employerTax: { code: "6010", name: "Employer UIF and SDL", group: "expense" },
} as const satisfies Record<string, Omit<Account, "key">>;
export type AccountKey = keyof typeof ACCOUNTS;

/** Accounts a category from Accounting can be put under instead of being a
 * normal income or cost. */
export const CATEGORY_CHOICES: AccountKey[] = ["cogs", "wages", "equipment", "otherAssets", "loans", "owner", "vat", "payrollTax", "otherOwed"];

/** Normal income and costs get an account per category. */
const categoryAccount = (type: "INCOME" | "EXPENSE", category: string): Account => ({
  key: `${type === "INCOME" ? "in" : "out"}:${category.trim().toLowerCase()}`,
  code: type === "INCOME" ? "4900" : "6900",
  name: category.trim(),
  group: type === "INCOME" ? "income" : "expense",
});
const known = (key: AccountKey): Account => ({ key, ...ACCOUNTS[key] });

/** A first guess from the name, shown on the page so it can be changed. */
export function guessAccount(type: "INCOME" | "EXPENSE", category: string): AccountKey | null {
  const c = category.toLowerCase();
  if (type === "EXPENSE" && /^(wages?|salar(y|ies)|wages? (and|&) salaries|salaries (and|&) wages?)$/.test(c.trim())) return "wages";
  if (/\b(loan|bond repayment)\b/.test(c)) return "loans";
  if (/\b(owner'?s?|shareholder'?s?|capital (contribution|introduced)|drawings?|dividends?)\b/.test(c)) return "owner";
  if (/^vat( payment| refund)?$/.test(c)) return "vat";
  if (/\b(paye|emp201)\b/.test(c)) return "payrollTax";
  if (type === "EXPENSE" && /^(new )?(equipment|vehicles?|machinery|furniture|computers?)( purchases?)?$/.test(c)) return "equipment";
  if (type === "EXPENSE" && /\b(purchases|stock bought|cost of (goods|sales))\b/.test(c)) return "cogs";
  return null;
}

export type Line = { account: Account; amount: number };
export type Entry = { date: Date; text: string; href?: string; lines: Line[] };

export type LedgerInput = {
  opening: { date: Date; amounts: Partial<Record<AccountKey, number>> } | null;
  categories: { type: "INCOME" | "EXPENSE"; category: string; account: string }[];
  transactions: { id: string; type: "INCOME" | "EXPENSE"; category: string; amount: number; date: Date; description: string | null; invoiceId: string | null; purchaseOrderId: string | null }[];
  invoices: { id: string; number: string; customer: string; date: Date; draft: boolean; total: number; taxRate: number }[];
  payments: { invoiceId: string; number: string; amount: number; date: Date; transactionId: string | null }[];
  creditNotes: { invoiceId: string; number: string; amount: number; date: Date; taxRate: number }[];
  bills: { id: string; number: string; supplier: string; date: Date; total: number; tax: number; category: string; transactionId: string | null; purchaseOrderId: string | null }[];
  billPayments: { billId: string; number: string; supplier: string; amount: number; date: Date }[];
  payroll: { id: string; date: Date; label: string; gross: number; net: number; paye: number; uif: number; other: number; employerUif: number; sdl: number }[];
  sars: { month: string; amount: number; date: Date }[];
  /** Stock moved, per kind and day. `products` is how many different ones. */
  movements: { kind: string; value: number; date: Date; product: string; productId: string; products?: number }[];
  /** What the movements add up to per product, when they come per day. */
  movedPerProduct?: { productId: string; value: number }[];
  revaluations: { date: Date; amount: number; productId: string; product: string }[];
  /** Stock on hand today at today's cost, to find what was there before history began. */
  products: { id: string; name: string; since: Date; value: number }[];
};

const cents = (n: number) => Math.round(n * 100) / 100;

/** Drops empty lines, rounds, and puts any rounding cent on the last line. */
function entry(date: Date, text: string, href: string | undefined, raw: [Account, number][]): Entry | null {
  const merged = new Map<string, Line>();
  for (const [account, amount] of raw) {
    const l = merged.get(account.key) ?? { account, amount: 0 };
    l.amount = cents(l.amount + cents(amount));
    merged.set(account.key, l);
  }
  const lines = [...merged.values()].filter((l) => l.amount !== 0);
  if (lines.length < 2) return null;
  const off = cents(lines.reduce((s, l) => s + l.amount, 0));
  if (off !== 0) {
    if (Math.abs(off) > 0.05) throw new Error(`Entry does not balance by ${off}: ${text}`);
    lines[lines.length - 1].amount = cents(lines[lines.length - 1].amount - off);
  }
  return { date, text, href, lines };
}

export function buildLedger(d: LedgerInput): Entry[] {
  const out: (Entry | null)[] = [];
  const A = Object.fromEntries((Object.keys(ACCOUNTS) as AccountKey[]).map((k) => [k, known(k)])) as Record<AccountKey, Account>;
  const chosen = new Map(d.categories.map((c) => [`${c.type}|${c.category.trim().toLowerCase()}`, c.account]));
  const accountFor = (type: "INCOME" | "EXPENSE", category: string): Account => {
    const set = chosen.get(`${type}|${category.trim().toLowerCase()}`);
    if (set === "normal") return categoryAccount(type, category);
    const key = set && set in ACCOUNTS ? (set as AccountKey) : guessAccount(type, category);
    return key ? A[key] : categoryAccount(type, category);
  };

  if (d.opening) {
    const lines = (Object.entries(d.opening.amounts) as [AccountKey, number][]).filter(([k, v]) => k in ACCOUNTS && v);
    const sum = lines.reduce((s, [, v]) => s + cents(v), 0);
    out.push(entry(d.opening.date, "Opening balances", undefined, [...lines.map(([k, v]) => [A[k], v] as [Account, number]), [A.opening, -sum]]));
  }

  // ---------- Selling ----------
  const paidInvoices = new Set(d.payments.map((p) => p.invoiceId));
  const split = (total: number, rate: number) => {
    const net = cents(total / (1 + rate / 100));
    return { net, tax: cents(total - net) };
  };
  for (const i of d.invoices) {
    if (i.draft && !paidInvoices.has(i.id)) continue;
    const { net, tax } = split(i.total, i.taxRate);
    out.push(entry(i.date, `Invoice ${i.number}, ${i.customer}`, `/dashboard/invoicing/${i.id}`, [[A.debtors, i.total], [A.sales, -net], [A.vat, -tax]]));
  }
  for (const n of d.creditNotes) {
    const { net, tax } = split(n.amount, n.taxRate);
    out.push(entry(n.date, `Credit note ${n.number}`, `/dashboard/invoicing/${n.invoiceId}`, [[A.sales, net], [A.vat, tax], [A.debtors, -n.amount]]));
  }
  for (const p of d.payments) {
    out.push(entry(p.date, `Payment for invoice ${p.number}`, `/dashboard/invoicing/${p.invoiceId}`, [[A.bank, p.amount], [A.debtors, -p.amount]]));
  }

  // ---------- Buying ----------
  for (const b of d.bills) {
    // Goods: the stock itself comes in through its movement at the product's
    // cost; whatever the supplier charged differently shows as a change in cost.
    const cost = b.purchaseOrderId ? A.stockPrice : accountFor("EXPENSE", b.category);
    out.push(entry(b.date, `Bill ${b.number}, ${b.supplier}`, `/dashboard/accounting/bills/${b.id}`, [[cost, b.total - b.tax], [A.vat, b.tax], [A.creditors, -b.total]]));
  }
  for (const p of d.billPayments) {
    out.push(entry(p.date, `Paid ${p.supplier}, ${p.number}`, `/dashboard/accounting/bills/${p.billId}`, [[A.creditors, p.amount], [A.bank, -p.amount]]));
  }

  // ---------- Payroll ----------
  for (const r of d.payroll) {
    const employer = r.employerUif + r.sdl;
    out.push(
      entry(r.date, `Payroll ${r.label}`, `/dashboard/payroll/${r.id}`, [
        [A.wages, r.gross],
        [A.employerTax, employer],
        [A.payrollTax, -(r.paye + r.uif + employer)],
        [A.otherOwed, -r.other],
        [A.bank, -r.net],
      ])
    );
  }
  for (const s of d.sars) out.push(entry(s.date, `SARS payment for ${s.month}`, "/dashboard/payroll/sars", [[A.payrollTax, s.amount], [A.bank, -s.amount]]));

  // ---------- Stock ----------
  const against = (kind: string): Account => {
    if (kind === "OPENING") return A.opening;
    if (kind === "ADJUSTMENT") return A.stockLoss;
    if (kind === "RECEIPT" || kind === "RECEIPT_REVERSED") return A.stockPrice;
    if (kind.startsWith("TRANSFER")) return A.transit;
    if (kind === "PRODUCTION" || kind === "CONSUMPTION") return A.stockPrice;
    return A.cogs;
  };
  const KIND_TEXT: Record<string, string> = { OPENING: "Opening stock", ADJUSTMENT: "Stock correction", RECEIPT: "Received", RECEIPT_REVERSED: "Receipt undone", SALE: "Sold", SALE_CANCELLED: "Sale undone", RETURN: "Returned", TRANSFER_OUT: "Sent to another branch", TRANSFER_IN: "Arrived from another branch", PRODUCTION: "Made", CONSUMPTION: "Used in production" };
  const tracked = new Map<string, number>();
  const track = (id: string, v: number) => tracked.set(id, (tracked.get(id) ?? 0) + v);
  for (const m of d.movements) {
    if (!d.movedPerProduct) track(m.productId, m.value);
    const many = (m.products ?? 1) > 1;
    out.push(entry(m.date, `${KIND_TEXT[m.kind] ?? "Stock"}: ${many ? `${m.products} products` : m.product}`, many ? "/dashboard/inventory" : `/dashboard/inventory/${m.productId}`, [[A.stock, m.value], [against(m.kind), -m.value]]));
  }
  for (const p of d.movedPerProduct ?? []) track(p.productId, p.value);
  for (const r of d.revaluations) {
    track(r.productId, r.amount);
    out.push(entry(r.date, `New cost: ${r.product}`, `/dashboard/inventory/${r.productId}`, [[A.stock, r.amount], [A.stockPrice, -r.amount]]));
  }
  for (const p of d.products) {
    const before = cents(p.value - (tracked.get(p.id) ?? 0));
    if (Math.abs(before) >= 0.05) out.push(entry(p.since, `Stock on hand at the start: ${p.name}`, `/dashboard/inventory/${p.id}`, [[A.stock, before], [A.opening, -before]]));
  }

  // ---------- Everything typed into Accounting ----------
  const paymentRows = new Set(d.payments.map((p) => p.transactionId));
  const billRows = new Set(d.bills.map((b) => b.transactionId));
  for (const t of d.transactions) {
    if (paymentRows.has(t.id) || billRows.has(t.id) || t.id.startsWith("payroll-") || t.id.startsWith("sars-")) continue;
    const href = `/dashboard/accounting/${t.id}`;
    const text = t.description || t.category;
    if (t.type === "INCOME" && t.invoiceId) out.push(entry(t.date, text, href, [[A.bank, t.amount], [A.debtors, -t.amount]]));
    // Deliveries from before supplier bills existed count as paid on the day.
    else if (t.purchaseOrderId) out.push(entry(t.date, text, href, [[A.stockPrice, t.amount], [A.bank, -t.amount]]));
    else if (t.type === "EXPENSE" && t.category === "Refunds") out.push(entry(t.date, text, href, [[A.refunds, t.amount], [A.bank, -t.amount]]));
    else if (t.type === "INCOME") out.push(entry(t.date, text, href, [[A.bank, t.amount], [accountFor("INCOME", t.category), -t.amount]]));
    else out.push(entry(t.date, text, href, [[accountFor("EXPENSE", t.category), t.amount], [A.bank, -t.amount]]));
  }

  return out.filter((e): e is Entry => e !== null).sort((a, b) => a.date.getTime() - b.date.getTime());
}

/* ---------- The reports ---------- */

export type Balance = Account & { amount: number };

/** Balance per account over entries from `from` up to, not including, `to`. */
export function balances(entries: Entry[], from: Date | null, to: Date): Balance[] {
  const sums = new Map<string, Balance>();
  for (const e of entries) {
    if ((from && e.date < from) || e.date >= to) continue;
    for (const l of e.lines) {
      const b = sums.get(l.account.key) ?? { ...l.account, amount: 0 };
      b.amount = cents(b.amount + l.amount);
      sums.set(l.account.key, b);
    }
  }
  return [...sums.values()].filter((b) => b.amount !== 0).sort((a, b) => a.code.localeCompare(b.code) || a.name.localeCompare(b.name));
}

const isProfit = (g: Group) => g === "income" || g === "cogs" || g === "expense";
const total = (list: Balance[]) => cents(list.reduce((s, b) => s + b.amount, 0));
const flip = (list: Balance[]) => list.map((b) => ({ ...b, amount: cents(-b.amount) }));

export function profitAndLoss(entries: Entry[], from: Date, to: Date) {
  const all = balances(entries, from, to);
  const income = flip(all.filter((b) => b.group === "income"));
  const cogs = all.filter((b) => b.group === "cogs");
  const expenses = all.filter((b) => b.group === "expense");
  const [i, c, e] = [total(income), total(cogs), total(expenses)];
  return { income, cogs, expenses, totals: { income: i, cogs: c, gross: cents(i - c), expenses: e, profit: cents(i - c - e) } };
}

/** What the company has, owes and is worth just before `to`. Profit since
 * `yearStart` is shown apart from the profit of earlier years. */
export function balanceSheet(entries: Entry[], to: Date, yearStart: Date) {
  const all = balances(entries, null, to);
  const assets = all.filter((b) => b.group === "asset");
  const liabilities = flip(all.filter((b) => b.group === "liability"));
  const thisYear = profitAndLoss(entries, yearStart, to).totals.profit;
  const everything = cents(-total(all.filter((b) => isProfit(b.group))));
  const profit = (key: string, code: string, name: string, amount: number): Balance => ({ key, code, name, group: "equity", amount });
  const equity = [
    ...flip(all.filter((b) => b.group === "equity")),
    profit("earlier", "3200", "Profit from earlier years", cents(everything - thisYear)),
    profit("thisYear", "3300", "Profit this year", thisYear),
  ].filter((b) => b.amount !== 0);
  return { assets, liabilities, equity, totals: { assets: total(assets), liabilities: total(liabilities), equity: total(equity) } };
}

/** Every account on one side or the other. Income and costs start at zero
 * each financial year; the profit from before is one line. */
export function trialBalance(entries: Entry[], to: Date, yearStart: Date) {
  const kept = balances(entries, null, to).filter((b) => !isProfit(b.group));
  const year = balances(entries, yearStart, to).filter((b) => isProfit(b.group));
  const earlier = total(balances(entries, null, yearStart < to ? yearStart : to).filter((b) => isProfit(b.group)));
  const rows = [...kept, ...(earlier ? [{ key: "earlier", code: "3200", name: "Profit from earlier years", group: "equity" as const, amount: earlier }] : []), ...year].sort(
    (a, b) => a.code.localeCompare(b.code) || a.name.localeCompare(b.name)
  );
  const debit = cents(rows.reduce((s, r) => s + Math.max(0, r.amount), 0));
  const credit = cents(rows.reduce((s, r) => s + Math.max(0, -r.amount), 0));
  return { rows, debit, credit };
}

/** One account's own lines with a running balance, for looking a figure up. */
export function accountLines(entries: Entry[], key: string, from: Date | null, to: Date) {
  let running = 0;
  let before = 0;
  const lines: { date: Date; text: string; href?: string; amount: number; balance: number }[] = [];
  let account: Account | null = null;
  for (const e of entries) {
    if (e.date >= to) break;
    for (const l of e.lines) {
      if (l.account.key !== key) continue;
      account = l.account;
      running = cents(running + l.amount);
      if (from && e.date < from) before = running;
      else lines.push({ date: e.date, text: e.text, href: e.href, amount: l.amount, balance: running });
    }
  }
  return { account, before, lines, balance: running };
}

/** The first day of the financial year `day` falls in. Most South African
 * companies start in March. */
export function yearStartOf(day: Date, startMonth = 3): Date {
  const y = day.getUTCFullYear() - (day.getUTCMonth() + 1 < startMonth ? 1 : 0);
  return new Date(Date.UTC(y, startMonth - 1, 1));
}
