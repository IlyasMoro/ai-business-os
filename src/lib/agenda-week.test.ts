import { expect, it } from "vitest";
import { weekOf } from "./agenda-week";

const today = new Date("2026-12-27T00:00:00Z");
const item = (id: string, from: string, to?: string) => ({ id, title: id, detail: "", href: "/", from, to });

it("puts things on their day and leaves out empty days, but never today", () => {
  const { days } = weekOf([item("a", "2026-12-28"), item("b", "2026-12-31"), item("late", "2026-12-20"), item("far", "2027-01-03")], today);
  expect(days.map((d) => [d.label, d.items.map((i) => i.id)])).toEqual([["Today", []], ["Tomorrow", ["a"]], ["Thursday 31 Dec", ["b"]]]);
});
it("names someone who is away once, and counts what doesn't fit", () => {
  const r = weekOf([item("leave", "2026-12-20", "2026-12-28"), item("b", "2026-12-28")], today, 1);
  expect(r.days.map((d) => d.items.length)).toEqual([1]);
  expect(r.more).toBe(1);
});
