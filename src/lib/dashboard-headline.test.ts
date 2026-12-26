import { describe, expect, it } from "vitest";
import { dashboardHeadline, type HeadlineFacts } from "./dashboard-headline";

const now = new Date("2026-12-24T12:00:00+02:00");
const quiet: HeadlineFacts = { overdue: [], lowStock: { products: 0, example: "" }, approvals: 0, tickets: { count: 0, oldest: null }, receivedToday: 0, ordersToday: 0, isNew: false };
const late = (customer: string, day: string, balance: number) => ({ customer, dueDate: new Date(`${day}T00:00:00+02:00`), balance });
const line = (facts: Partial<HeadlineFacts>) => dashboardHeadline({ ...quiet, ...facts }, now);

describe("dashboardHeadline", () => {
  it("puts late money first, with the oldest invoice", () => {
    const h = line({ overdue: [late("Salt River Catering", "2026-11-22", 2471.31), late("Bellville Lodge", "2026-12-20", 8909.36)], lowStock: { products: 3, example: "Eggs" } });
    expect(h.title.replace(/\s/g, " ")).toBe("R 11,380.67 is overdue from customers");
    expect(h.detail).toBe("2 invoices. The oldest is Salt River Catering, since 22 November.");
    expect(h.topic).toBe("invoices");
  });
  it("puts a serious warning before everything, without details", () => {
    const h = line({ warnings: 2, overdue: [late("Bellville Lodge", "2026-12-20", 500)] });
    expect(h).toMatchObject({ title: "2 serious warnings to check", href: "/dashboard/security", topic: "fraud" });
    expect(line({ warnings: 0 }).title).toBe("Everything is up to date");
  });
  it("names the customer when only one owes, and the year when it is an old one", () => {
    const h = line({ overdue: [late("Bellville Lodge", "2025-12-20", 500)] });
    expect(h.title).toContain("overdue from Bellville Lodge");
    expect(h.detail).toBe("1 invoice, since 20 December 2025.");
  });
  it("never shows money to someone who can't open invoices", () => {
    expect(line({ overdue: null, lowStock: { products: 1, example: "Eggs: 4 left at Goodwood." } }).title).toBe("1 product needs reordering");
  });
  it("skips late invoices with nothing left to pay", () => {
    expect(line({ overdue: [late("A", "2026-12-01", 0)] }).title).toBe("Everything is up to date");
  });
  it("then approvals, then tickets", () => {
    expect(line({ approvals: 2, tickets: { count: 3, oldest: "Late delivery" } }).topic).toBe("approvals");
    expect(line({ tickets: { count: 1, oldest: "Late delivery" } })).toMatchObject({ title: "1 customer ticket is open", detail: "Waiting longest: Late delivery" });
  });
  it("mentions today's money, and leads with it on a clear day", () => {
    expect(line({ tickets: { count: 1, oldest: null }, receivedToday: 100 }).detail).toMatch(/received today\.$/);
    expect(line({ receivedToday: 12400, ordersToday: 8 })).toMatchObject({ detail: "8 new orders. Nothing is late." });
  });
  it("helps a new company start", () => {
    expect(line({ isNew: true }).href).toBe("/dashboard/crm/new");
  });
});
