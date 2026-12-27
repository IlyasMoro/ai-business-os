import { describe, expect, it } from "vitest";
import { accountLines, balanceSheet, buildLedger, guessAccount, profitAndLoss, trialBalance, yearStartOf, type LedgerInput } from "./ledger";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const empty: LedgerInput = { opening: null, categories: [], transactions: [], invoices: [], payments: [], creditNotes: [], bills: [], billPayments: [], payroll: [], sars: [], movements: [], revaluations: [], products: [] };
const tx = (over: object) => ({ id: "t", type: "EXPENSE" as const, category: "Rent", amount: 100, date: d("2026-06-01"), description: null, invoiceId: null, purchaseOrderId: null, ...over });

/** A small but complete month: buy 10 at R60, sell 4 at R100 plus VAT. */
const month: LedgerInput = {
  ...empty,
  opening: { date: d("2026-03-01"), amounts: { bank: 10_000, loans: -4_000 } },
  bills: [{ id: "b", number: "BILL0001", supplier: "Makro", date: d("2026-06-02"), total: 690, tax: 90, category: "Stock purchases", transactionId: "tb", purchaseOrderId: "po" }],
  billPayments: [{ billId: "b", number: "BILL0001", supplier: "Makro", amount: 200, date: d("2026-06-20") }],
  movements: [
    { kind: "RECEIPT", value: 600, date: d("2026-06-02"), product: "Milk", productId: "p" },
    { kind: "SALE", value: -240, date: d("2026-06-05"), product: "Milk", productId: "p" },
    { kind: "ADJUSTMENT", value: -60, date: d("2026-06-06"), product: "Milk", productId: "p" },
  ],
  products: [{ id: "p", name: "Milk", since: d("2026-01-01"), value: 300 }],
  invoices: [
    { id: "i", number: "INV0001", customer: "Anna", date: d("2026-06-05"), draft: false, total: 460, taxRate: 15 },
    { id: "x", number: "INV0002", customer: "Anna", date: d("2026-06-05"), draft: true, total: 999, taxRate: 15 },
  ],
  payments: [{ invoiceId: "i", number: "INV0001", amount: 230, date: d("2026-06-10"), transactionId: "tp" }],
  creditNotes: [{ invoiceId: "i", number: "CN0001", amount: 115, date: d("2026-06-12"), taxRate: 15 }],
  payroll: [{ id: "r", date: d("2026-06-30"), label: "June", gross: 1000, net: 890, paye: 100, uif: 10, other: 0, employerUif: 10, sdl: 10 }],
  sars: [{ month: "2026-06", amount: 130, date: d("2026-07-05") }],
  transactions: [tx({ id: "tb", purchaseOrderId: "po", amount: 690 }), tx({ id: "tp", type: "INCOME", invoiceId: "i", amount: 230 }), tx({ id: "payroll-r-main", amount: 1000 }), tx({ id: "rent" }), tx({ id: "van", category: "Vehicle", amount: 5000 })],
};

describe("ledger", () => {
  const entries = buildLedger(month);
  it("balances every entry", () => {
    for (const e of entries) expect(Math.abs(e.lines.reduce((s, l) => s + l.amount, 0))).toBeLessThan(0.001);
  });

  it("gives the right profit and loss", () => {
    const pl = profitAndLoss(entries, d("2026-06-01"), d("2026-07-01"));
    expect(pl.totals).toEqual({ income: 300, cogs: 300, gross: 0, expenses: 1120, profit: -1120 });
    expect(pl.cogs.map((c) => [c.name, c.amount])).toEqual([["Cost of goods sold", 240], ["Stock losses and counts", 60]]);
    // Buying a van is not a cost of the month.
    expect(pl.expenses.map((e) => e.name)).toEqual(["Wages", "Employer UIF and SDL", "Rent"]);
  });

  it("gives a balance sheet that balances, with the right figures", () => {
    const bs = balanceSheet(entries, d("2026-07-01"), d("2026-03-01"));
    const get = (list: { key: string; amount: number }[], k: string) => list.find((a) => a.key === k)?.amount;
    expect(get(bs.assets, "bank")).toBe(10_000 + 230 - 200 - 890 - 100 - 5000);
    expect(get(bs.assets, "debtors")).toBe(460 - 230 - 115);
    expect(get(bs.assets, "stock")).toBe(300);
    expect(get(bs.assets, "equipment")).toBe(5000);
    expect(get(bs.liabilities, "creditors")).toBe(490);
    expect(get(bs.liabilities, "vat")).toBe(60 - 15 - 90);
    expect(get(bs.liabilities, "payrollTax")).toBe(130);
    expect(bs.totals.assets).toBeCloseTo(bs.totals.liabilities + bs.totals.equity, 2);
    // Paying SARS clears what was owed.
    expect(get(balanceSheet(entries, d("2026-08-01"), d("2026-03-01")).liabilities, "payrollTax")).toBeUndefined();
  });

  it("gives a trial balance that agrees, and moves old profit to one line", () => {
    const tb = trialBalance(entries, d("2026-07-01"), d("2026-03-01"));
    expect(tb.debit).toBe(tb.credit);
    const next = trialBalance(entries, d("2027-04-01"), d("2027-03-01"));
    expect(next.debit).toBe(next.credit);
    expect(next.rows.some((r) => r.group === "income")).toBe(false);
    expect(next.rows.find((r) => r.key === "earlier")?.amount).toBe(1120);
  });

  it("finds stock that was there before history began", () => {
    const e = buildLedger({ ...empty, products: [{ id: "p", name: "Milk", since: d("2026-01-01"), value: 500 }], movements: [{ kind: "SALE", value: -100, date: d("2026-02-01"), product: "Milk", productId: "p" }] });
    expect(balanceSheet(e, d("2026-03-01"), d("2026-01-01")).assets).toMatchObject([{ key: "stock", amount: 500 }]);
    expect(balanceSheet(e, d("2026-01-15"), d("2026-01-01")).assets).toMatchObject([{ key: "stock", amount: 600 }]);
  });

  it("follows the owner's choice for a category over the guess", () => {
    expect(guessAccount("EXPENSE", "Loan repayment")).toBe("loans");
    expect(guessAccount("INCOME", "Owner contribution")).toBe("owner");
    expect(guessAccount("EXPENSE", "Equipment rental")).toBeNull();
    expect(guessAccount("EXPENSE", "Fuel")).toBeNull();
    expect(guessAccount("EXPENSE", "Meat purchases")).toBe("cogs");
    expect(guessAccount("EXPENSE", "Equipment purchases")).toBe("equipment");
    const e = buildLedger({ ...empty, categories: [{ type: "EXPENSE", category: "rent", account: "equipment" }], transactions: [tx({})] });
    expect(profitAndLoss(e, d("2026-06-01"), d("2026-07-01")).totals.profit).toBe(0);
  });

  it("lists one account with a running balance", () => {
    const { before, lines, balance } = accountLines(entries, "debtors", d("2026-06-10"), d("2026-07-01"));
    expect([before, lines.map((l) => l.balance), balance]).toEqual([460, [230, 115], 115]);
  });

  it("starts the year in March", () => {
    expect(yearStartOf(d("2026-02-28"))).toEqual(d("2025-03-01"));
    expect(yearStartOf(d("2026-03-01"))).toEqual(d("2026-03-01"));
  });
});
