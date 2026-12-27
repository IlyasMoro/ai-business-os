import { describe, expect, it } from "vitest";
import { findFraud, riskByPerson, type Change, type FraudInput } from "./fraud-rules";

const now = new Date("2026-12-20T10:00:00Z");
const ago = (days: number, hours = 0) => new Date(now.getTime() - days * 86_400_000 - hours * 3_600_000);
const input = (over: Partial<FraudInput> = {}): FraudInput => ({
  now, changes: [], expenses: [], purchaseOrders: [], sales: [], writeOffs: [], stockValue: 0, payItems: [], employees: [], creditNotes: [], bills: [], bank: { covered: null, missingIn: [], open: [] }, people: 3, hours: { start: 5, end: 22 }, ...over,
});
let id = 0;
const change = (over: Partial<Change>): Change => ({ id: ++id, at: ago(1), userId: "u1", userName: "Thabo", ip: "1.1.1.1", device: "Chrome on Windows", action: "UPDATE", entity: "Product", entityId: "x", label: null, before: null, after: null, ...over });
const rules = (over: Partial<FraudInput>) => findFraud(input(over)).map((f) => f.rule);
const expense = (over: object) => ({ id: `e${++id}`, category: "Fuel", amount: 800, description: null, date: ago(3), createdBySystem: false, ...over });
const po = (over: object) => ({ id: `p${++id}`, poNumber: `PO${id}`, status: "ORDERED", total: 4000, createdAt: ago(5), receivedAt: null, supplier: { id: "s1", name: "Makro", createdAt: ago(400) }, ...over });
const worker = { id: "w1", name: "Lindiwe", email: null, salary: 10_000, active: true };
const pay = (over: object) => ({ id: `i${++id}`, runId: "r1", run: "1 Dec to 31 Dec", paid: true, paidAt: ago(1), start: new Date("2026-12-01"), end: new Date("2026-12-31"), gross: 10_000, employee: worker, ...over });

describe("fraud rules", () => {
  it("stay quiet on a normal month", () => {
    expect(
      rules({
        expenses: [expense({ date: ago(30) }), expense({ date: ago(20) }), expense({ amount: 810 }), expense({ createdBySystem: true }), expense({ createdBySystem: true })],
        purchaseOrders: [po({}), po({ total: 4100 }), po({ createdAt: ago(40) })],
        sales: [{ orderId: "o1", orderNumber: "SO1", at: ago(2), cancelled: false, lines: [{ productId: "a", product: "Milk", quantity: 5, unitPrice: 20, cost: 15 }] }],
        payItems: [pay({}), pay({ runId: "r0", start: new Date("2026-11-01"), end: new Date("2026-11-30") })],
        employees: [{ id: "w1", name: "Lindiwe", email: null, active: true }, { id: "w2", name: "Sipho", email: null, active: true }],
        changes: [change({ action: "LOGIN", entity: "User" }), change({ entity: "Transaction", action: "CREATE", after: { type: "EXPENSE", amount: 900, date: "2026-12-18T00:00:00" } })],
      })
    ).toEqual([]);
  });

  it("find an expense entered twice, unless the descriptions differ", () => {
    expect(rules({ expenses: [expense({}), expense({ date: ago(2) })] })).toEqual(["double-expense"]);
    expect(rules({ expenses: [expense({ description: "Truck 1" }), expense({ description: "Truck 2" })] })).toEqual([]);
    expect(rules({ expenses: [expense({ date: ago(9) }), expense({})] })).toEqual([]);
  });

  it("find the same purchase order twice, not a cancelled one", () => {
    expect(rules({ purchaseOrders: [po({}), po({})] })).toEqual(["double-purchase"]);
    expect(rules({ purchaseOrders: [po({}), po({ status: "CANCELLED" })] })).toEqual([]);
  });

  it("find an expense far above its category", () => {
    const usual = Array.from({ length: 9 }, (_, i) => expense({ amount: 700 + i * 20, date: ago(10 * i + 5) }));
    expect(rules({ expenses: [...usual, expense({ amount: 9000 })] })).toEqual(["unusual-expense"]);
    expect(rules({ expenses: [...usual, expense({ amount: 1100 })] })).toEqual([]);
  });

  it("find sales below cost and a price lowered for one sale", () => {
    const sale = { orderId: "o1", orderNumber: "SO1", at: ago(1, -1), cancelled: false, lines: [{ productId: "tv", product: "TV", quantity: 1, unitPrice: 2000, cost: 4000 }] };
    expect(rules({ sales: [sale] })).toEqual(["below-cost"]);
    const dip = findFraud(
      input({
        sales: [{ ...sale, lines: [{ ...sale.lines[0], cost: 0 }] }],
        changes: [
          change({ entityId: "tv", label: "TV", at: ago(1), before: { unitPrice: 6000 }, after: { unitPrice: 2000 } }),
          change({ entityId: "tv", label: "TV", at: ago(1, -2), before: { unitPrice: 2000 }, after: { unitPrice: 6000 } }),
        ],
      })
    );
    expect(dip).toMatchObject([{ rule: "price-dip", level: "HIGH", amount: 4000, userName: "Thabo" }]);
  });

  it("find a sent invoice deleted, and a payment someone recorded and removed", () => {
    const found = findFraud(
      input({
        changes: [
          change({ entity: "Invoice", action: "DELETE", label: "INV0001", before: { status: "DRAFT", totalAmount: 5 } }),
          change({ entity: "Invoice", action: "DELETE", label: "INV0002", before: { status: "SENT", totalAmount: 500 } }),
          change({ entity: "InvoicePayment", entityId: "pay1", action: "CREATE", after: { amount: 700 } }),
          change({ entity: "InvoicePayment", entityId: "pay1", action: "DELETE", before: { amount: 700, invoiceId: "inv" } }),
        ],
      })
    );
    expect(found.map((f) => [f.rule, f.level])).toEqual([["invoice-deleted", "HIGH"], ["payment-removed", "HIGH"]]);
    expect(found[1].href).toBe("/dashboard/invoicing/inv");
  });

  it("find a credit note by who took the money, but not in a company of one", () => {
    const creditNotes = [{ id: "c", creditNumber: "CN1", amount: 300, at: ago(1), userId: "u1", userName: "Thabo", invoiceId: "i", invoiceNumber: "INV1", paymentUserIds: ["u1"] }];
    expect(rules({ creditNotes })).toEqual(["own-credit"]);
    expect(rules({ creditNotes, people: 1 })).toEqual([]);
  });

  it("add up what one person writes off in a week", () => {
    const off = { id: "m", at: ago(1), userId: "u1", userName: "Thabo", product: "Whisky", value: 700, reason: "LOST" };
    expect(rules({ writeOffs: [off], stockValue: 50_000 })).toEqual([]);
    expect(rules({ writeOffs: [off, off], stockValue: 50_000 })).toEqual(["stock-loss"]);
    // A big warehouse loses more in a normal week.
    expect(rules({ writeOffs: [off, off], stockValue: 1_000_000 })).toEqual([]);
  });

  it("find payroll problems", () => {
    expect(rules({ payItems: [pay({ employee: { ...worker, active: false } })] })).toEqual(["ghost"]);
    expect(rules({ payItems: [pay({ gross: 18_000 })] })).toEqual(["overpaid"]);
    expect(rules({ payItems: [pay({}), pay({ runId: "r2", start: new Date("2026-12-15") })] })).toEqual(["paid-twice"]);
    expect(rules({ employees: [{ id: "a", name: "Jan Smit", email: "j@x.co", active: true }, { id: "b", name: "jan  smit", email: "J@x.co", active: true }] })).toEqual(["double-employee"]);
    expect(rules({ changes: [change({ entity: "Employee", before: { salary: 10_000 }, after: { salary: 13_000 } })] })).toEqual(["salary-raised"]);
    const changes = [change({ entity: "Employee", entityId: "w1", action: "CREATE", at: ago(10) }), change({ entity: "PayrollRun", entityId: "r1", after: { status: "PAID" } })];
    expect(rules({ payItems: [pay({})], changes })).toEqual(["hired-and-paid"]);
    expect(rules({ payItems: [pay({})], changes, people: 1 })).toEqual([]);
  });

  it("find a big order at a brand new supplier", () => {
    expect(rules({ purchaseOrders: [po({ status: "RECEIVED", total: 20_000, receivedAt: ago(1), supplier: { id: "n", name: "New", createdAt: ago(2) } })] })).toEqual(["new-supplier"]);
  });

  it("find a guessed password and a new device that touches money", () => {
    const miss = (h: number) => change({ entity: "User", action: "LOGIN_FAILED", at: ago(1, h), ip: "9.9.9.9" });
    const login = (days: number, over = {}) => change({ entity: "User", action: "LOGIN", at: ago(days), ...over });
    expect(rules({ changes: [miss(0.5), miss(0.4), miss(0.3), miss(0.2), login(1)] })).toEqual(["guessed"]);
    expect(rules({ changes: [miss(0.2), login(1)] })).toEqual([]);
    const strange = login(1, { ip: "8.8.8.8", device: "Firefox on Linux" });
    const money = change({ entity: "Transaction", at: ago(1, -0.2) });
    expect(rules({ changes: [login(5), login(4), login(3), strange, money] })).toEqual(["new-device"]);
    expect(rules({ changes: [login(5), login(4), login(3), login(1), money] })).toEqual([]);
  });

  it("find night work, mass deletes and mass downloads", () => {
    const night = new Date("2026-12-19T00:30:00Z"); // 02:30 in South Africa
    expect(rules({ changes: Array.from({ length: 3 }, () => change({ entity: "Transaction", at: night })) })).toEqual(["night-work"]);
    expect(rules({ changes: Array.from({ length: 10 }, () => change({ entity: "Customer", action: "DELETE" })) })).toEqual(["mass-delete"]);
    expect(rules({ changes: Array.from({ length: 10 }, () => change({ entity: "OrderItem", action: "DELETE" })) })).toEqual([]);
    expect(rules({ changes: Array.from({ length: 4 }, () => change({ entity: "Export", action: "EXPORT", label: "Customers" })) })).toEqual(["mass-export"]);
  });

  it("find new admins and two step sign in switched off", () => {
    expect(rules({ changes: [change({ entity: "User", before: { role: "EMPLOYEE" }, after: { role: "ADMIN" } })] })).toEqual(["more-power"]);
    expect(rules({ changes: [change({ entity: "User", before: { twoFactorEnabledAt: "2026-01-01T00:00:00" }, after: { twoFactorEnabledAt: null } })] })).toEqual(["two-step-off"]);
  });

  it("give the same finding the same key every time", () => {
    const i = input({ expenses: [expense({ id: "a" }), expense({ id: "b" })] });
    expect(findFraud(i)).toEqual(findFraud(i));
  });
});

it("ranks people by what is open or confirmed", () => {
  const a = (userId: string, level: string, status = "OPEN") => ({ userId, userName: userId, level, status });
  expect(riskByPerson([a("ann", "LOW"), a("bob", "HIGH"), a("cat", "HIGH", "CONFIRMED"), a("dan", "HIGH", "CLEARED")]).map((p) => p.name)).toEqual(["cat", "bob"]);
});

describe("bills and the bank", () => {
  const supplier = { id: "s1", name: "Makro" };
  const bill = (over: object) => ({ id: `b${++id}`, billNumber: `BILL${id}`, reference: null, total: 5000, issued: ago(4), supplier, order: null, ...over });
  it("a bill above its order, not a rounding", () => {
    expect(rules({ bills: [bill({ order: { poNumber: "PO1", total: 4000 } })] })).toEqual(["bill-over-order"]);
    expect(rules({ bills: [bill({ order: { poNumber: "PO1", total: 4990 } })] })).toEqual([]);
  });
  it("the same bill twice, but not two invoices or next month's rent", () => {
    expect(rules({ bills: [bill({ issued: ago(6) }), bill({})] })).toEqual(["double-bill"]);
    expect(rules({ bills: [bill({ reference: "A1" }), bill({ reference: "A2" })] })).toEqual([]);
    expect(rules({ bills: [bill({ issued: ago(34) }), bill({})] })).toEqual([]);
  });
  it("money that is missing on the bank statement", () => {
    const payment = { id: "p1", amount: 1200, date: ago(12), invoiceId: "i1", invoiceNumber: "INV0001", userId: "u1", userName: "Thabo" };
    const line = (amount: number, days = 10) => ({ id: `l${++id}`, date: ago(12), amount, description: "EFT 123", importedAt: ago(days) });
    const covered = { from: ago(60), to: ago(1) };
    expect(rules({ bank: { covered, missingIn: [payment], open: [] } })).toEqual(["not-on-bank"]);
    expect(rules({ bank: { covered, missingIn: [payment], open: [line(1200)] } })).toEqual([]);
    expect(rules({ bank: { covered, missingIn: [{ ...payment, date: ago(3) }], open: [] } })).toEqual([]);
    expect(rules({ bank: { covered: null, missingIn: [payment], open: [line(-900)] } })).toEqual([]);
    expect(rules({ bank: { covered, missingIn: [], open: [line(-900), line(-900, 2), line(-100)] } })).toEqual(["unknown-money-out"]);
  });
  it("a changed pay account, not the first one", () => {
    const at = (before: string | null) => change({ entity: "EmployeeTaxInfo", label: "Lindiwe", before: { bankAccount: before }, after: { bankAccount: "(hidden)" } });
    expect(rules({ changes: [at("(hidden)")] })).toEqual(["pay-account"]);
    expect(rules({ changes: [at(null)] })).toEqual([]);
  });
});
