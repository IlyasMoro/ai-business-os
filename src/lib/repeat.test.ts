import { expect, it } from "vitest";
import { nextAfter, perMonth } from "./repeat";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

it("keeps its day of the month, also around February", () => {
  let day = d("2027-01-31");
  const seen = [];
  for (let i = 0; i < 3; i++) seen.push((day = nextAfter(day, "MONTH", 31)).toISOString().slice(0, 10));
  expect(seen).toEqual(["2027-02-28", "2027-03-31", "2027-04-30"]);
  expect(nextAfter(d("2026-11-30"), "QUARTER", 30)).toEqual(d("2027-02-28"));
  expect(nextAfter(d("2028-02-29"), "YEAR", 29)).toEqual(d("2029-02-28"));
  expect(nextAfter(d("2026-12-28"), "WEEK", 28)).toEqual(d("2027-01-04"));
});

it("works out the monthly income", () => {
  expect([perMonth(100, "WEEK"), perMonth(300, "QUARTER"), perMonth(1200, "YEAR")]).toEqual([433.33, 100, 100]);
});
