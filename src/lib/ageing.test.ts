import { expect, it } from "vitest";
import { ageByPerson, bucketOf } from "./ageing";
import { billPaymentBlocker, billStatus, orderDifference, vatInside } from "./bill-rules";

const now = new Date("2026-12-27T08:00:00Z");
const due = (days: number) => new Date(Date.UTC(2026, 11, 27 - days));

it("puts each amount in the right column", () => {
  expect([0, 1, 30, 31, 60, 61, 90, 91].map((d) => bucketOf(due(d), now))).toEqual(["current", "d30", "d30", "d60", "d60", "d90", "d90", "older"]);
  // Due today is not late, even late in the evening in South Africa.
  expect(bucketOf(due(0), new Date("2026-12-27T21:30:00Z"))).toBe("current");
});

it("adds up per person, the latest payer first", () => {
  const { rows, total } = ageByPerson(
    [
      { personId: "a", name: "Anna", dueDate: due(-5), owed: 1000 },
      { personId: "b", name: "Ben", dueDate: due(40), owed: 200.1 },
      { personId: "b", name: "Ben", dueDate: due(100), owed: 100.2 },
      { personId: "c", name: "Cat", dueDate: due(5), owed: 0 },
    ],
    now
  );
  expect(rows.map((r) => [r.name, r.total, r.oldest])).toEqual([["Ben", 300.3, 100], ["Anna", 1000, 0]]);
  expect(total).toMatchObject({ current: 1000, d60: 200.1, older: 100.2, total: 1300.3 });
});

it("knows a bill's status, its VAT and a price that differs from the order", () => {
  expect(billStatus({ totalAmount: 100, amountPaid: 100, dueDate: due(50) }, now)).toBe("PAID");
  expect(billStatus({ totalAmount: 100, amountPaid: 40, dueDate: due(50) }, now)).toBe("OVERDUE");
  expect(billStatus({ totalAmount: 100, amountPaid: 40, dueDate: due(-1) }, now)).toBe("PART");
  expect(vatInside(115, 15)).toBe(15);
  expect(orderDifference(1150, 150, 1000)).toBe(0);
  expect(orderDifference(1200, 0, 1000)).toBe(200);
  expect(orderDifference(1005, 0, 1000)).toBe(0);
  expect(billPaymentBlocker(100.01, 100)).toMatch("more than");
  expect(billPaymentBlocker(100, 100)).toBeNull();
});
