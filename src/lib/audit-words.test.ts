import { expect, it } from "vitest";
import { describeChange, entityHref, entityName } from "./audit-words";
import { formatCurrency } from "./utils";
import { parseMoney, protectionProblem } from "./protection";

it("says what changed in plain words", () => {
  const names = new Map([["s1", "Makro"]]);
  expect(describeChange({ action: "UPDATE", before: { unitPrice: 120, supplierId: null, status: "DRAFT" }, after: { unitPrice: 80, supplierId: "s1", status: "SENT" } }, names)).toEqual([
    { field: "Unit price", from: formatCurrency(120), to: formatCurrency(80) },
    { field: "Supplier", from: "nothing", to: "Makro" },
    { field: "Status", from: "Draft", to: "Sent" },
  ]);
  expect(describeChange({ action: "DELETE", before: { id: "x", companyId: "c", name: "Milk", active: true, date: "2026-12-01T00:00:00" }, after: null }, names)).toEqual([
    { field: "Name", from: "Milk" },
    { field: "Active", from: "Yes" },
    { field: "Date", from: "1 Dec 2026" },
  ]);
  expect(describeChange({ action: "LOGIN", before: null, after: null }, names)).toEqual([]);
});

it("names records and links to them", () => {
  expect(entityName("PurchaseOrder")).toBe("Purchase order");
  expect(entityName("CustomField")).toBe("Custom field");
  expect(entityHref("Invoice", "i1")).toBe("/dashboard/invoicing/i1");
  expect(entityHref("OrderItem", "x")).toBeNull();
});

it("refuses rules nobody could follow", () => {
  const rules = { booksLockedUntil: null, twoPersonPayroll: false, twoPersonPurchases: null, dayStart: 5, dayEnd: 22 };
  // 23:30 UTC is already the next day in South Africa.
  const ctx = { buying: false, managers: 1, people: 1, now: new Date("2026-12-20T23:30:00Z") };
  expect(protectionProblem(rules, ctx)).toBeNull();
  expect(protectionProblem({ ...rules, twoPersonPayroll: true }, ctx)).toMatch("second owner or admin");
  expect(protectionProblem(rules, { ...ctx, buying: true })).toMatch("second team member");
  expect(protectionProblem(rules, { ...ctx, buying: true, people: 2 })).toMatch("amount");
  expect(protectionProblem({ ...rules, booksLockedUntil: new Date("2026-12-20") }, ctx)).toBeNull();
  expect(protectionProblem({ ...rules, booksLockedUntil: new Date("2026-12-21") }, ctx)).toMatch("yesterday");
  expect(protectionProblem({ ...rules, booksLockedUntil: new Date("nope") }, ctx)).toMatch("valid date");
  expect([parseMoney("R 10,000.50"), parseMoney(""), parseMoney("abc"), parseMoney("-5")]).toEqual([10000.5, null, null, null]);
});
