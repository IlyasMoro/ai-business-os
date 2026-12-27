import { expect, it } from "vitest";
import { statementLines } from "./statement-lines";

const d = (s: string) => new Date(s);
const inv = (over: object) => ({ invoiceNumber: "INV1", issueDate: d("2026-10-01"), dueDate: d("2026-10-31"), totalAmount: 100.1, amountPaid: 0, payments: [], creditNotes: [], ...over });

it("runs a balance, with what came earlier on top", () => {
  const r = statementLines([inv({ amountPaid: 40, payments: [{ amount: 40, paidAt: d("2026-10-10") }] }), inv({ invoiceNumber: "INV2", issueDate: d("2026-11-05"), totalAmount: 0.2 })], d("2026-11-01"));
  expect(r).toMatchObject({ before: 60.1, balance: 60.3 });
  expect(r.lines).toHaveLength(1);
});
it("counts money from before payments were kept one by one", () => {
  const r = statementLines([inv({ amountPaid: 100.1 })], d("2026-09-01"), d("2026-12-01"));
  expect(r.balance).toBe(0);
  expect(r.lines[1]).toMatchObject({ text: "Payment for INV1", date: d("2026-10-31") });
});
