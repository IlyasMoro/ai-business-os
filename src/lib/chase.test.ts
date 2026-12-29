import { expect, it } from "vitest";
import { chaseMessage, chaseTone } from "./chase";

const now = new Date("2026-12-29T10:00:00Z");
const inv = (n: number, days: number, owed: number) => ({ invoiceNumber: `INV${n}`, dueDate: new Date(now.getTime() - days * 86_400_000), owed });
const say = (invoices: ReturnType<typeof inv>[]) => chaseMessage({ customer: "Cape Grill", sender: "Ilyas", company: "Synmart", invoices, now });

it("gets firmer the later it is", () => {
  expect([1, 7, 8, 30, 31].map(chaseTone)).toEqual(["friendly", "friendly", "firm", "firm", "last"]);
  expect(say([inv(1, 2, 100)])).toContain("friendly reminder about invoice INV1 for");
  expect(say([inv(1, 12, 100)])).toContain("12 days late");
  expect(say([inv(1, 40, 100)])).toContain("Please pay by 5 Jan 2027");
});

it("adds several invoices up and judges by the oldest", () => {
  const text = say([inv(2, 3, 0.1), inv(1, 45, 0.2)]);
  expect(text).toContain("2 unpaid invoices (INV1, INV2)");
  expect(text).toMatch(/0\.30 together/);
  expect(text).toContain("45 days late");
  expect(say([1, 2, 3, 4, 5].map((n) => inv(n, n, 10)))).toContain("and 2 more");
});
