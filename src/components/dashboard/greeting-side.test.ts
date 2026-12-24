import { describe, expect, it } from "vitest";
import { lastSevenDays } from "./greeting-side";

describe("lastSevenDays", () => {
  const today = new Date("2026-12-24T00:00:00+02:00");
  const at = (iso: string, amount: number) => ({ date: new Date(`${iso}+02:00`), amount });
  it("puts each payment on its own South African day, today last", () => {
    const days = lastSevenDays(today, [at("2026-12-24T00:00:00", 5), at("2026-12-23T23:59:59", 7), at("2026-12-18T00:00:00", 11), at("2026-12-17T23:59:59", 100)]);
    expect(days.map((d) => d.total)).toEqual([11, 0, 0, 0, 0, 7, 5]);
  });
});
