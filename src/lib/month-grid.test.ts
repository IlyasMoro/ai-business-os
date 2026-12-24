import { describe, expect, it } from "vitest";
import { dayKey, monthKey, monthWeeks, parseMonth, todayInSouthAfrica } from "./month-grid";

describe("month grid", () => {
  it("starts on Monday and covers the whole month", () => {
    const weeks = monthWeeks(new Date(2026, 11, 24));
    expect(dayKey(weeks[0][0])).toBe("2026-11-30");
    expect(dayKey(weeks.at(-1)![6])).toBe("2027-01-03");
    expect(weeks).toHaveLength(5);
    // February 2027 starts on a Monday and has exactly four weeks.
    expect(monthWeeks(new Date(2027, 1, 1))).toHaveLength(4);
  });
  it("reads the month from the address, or takes this one", () => {
    const today = new Date(2026, 11, 24);
    expect(monthKey(parseMonth("2027-02", today))).toBe("2027-02");
    expect(monthKey(parseMonth("2027-13", today))).toBe("2026-12");
    expect(monthKey(parseMonth(undefined, today))).toBe("2026-12");
  });
  it("knows the day in South Africa late in the evening", () => {
    expect(dayKey(todayInSouthAfrica(new Date("2026-12-24T22:30:00Z")))).toBe("2026-12-25");
  });
});
