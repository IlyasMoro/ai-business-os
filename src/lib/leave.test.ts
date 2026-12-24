import { describe, expect, it } from "vitest";
import { leaveBalances, leaveCycle, legalMinimum, publicHolidays, unpaidLeaveInPeriod, workingDays } from "./leave";

const d = (s: string) => new Date(s);

describe("public holidays", () => {
  it("knows South Africa's days, Easter included", () => {
    const y = publicHolidays(2027);
    for (const day of ["2027-01-01", "2027-03-26", "2027-03-29", "2027-04-27", "2027-06-16", "2027-12-16", "2027-12-25"]) expect(y.has(day)).toBe(true);
    // 21 March 2027 is a Sunday, so Monday the 22nd is off as well.
    expect(y.has("2027-03-22")).toBe(true);
    expect(publicHolidays(2026).has("2026-04-03")).toBe(true);
    expect(publicHolidays(2026).has("2026-08-10")).toBe(true);
  });
});

describe("working days", () => {
  it("leaves out weekends and public holidays", () => {
    // Thursday 24 December to Friday 1 January: 25 and 1 are holidays, 26 is a Saturday.
    expect(workingDays(d("2026-12-24"), d("2027-01-01"), 5)).toBe(5);
    expect(workingDays(d("2026-12-24"), d("2027-01-02"), 6)).toBe(6);
    expect(workingDays(d("2027-01-09"), d("2027-01-10"), 5)).toBe(0);
  });
});

describe("leave cycles and balances", () => {
  it("counts cycles from the first day of work", () => {
    expect(leaveCycle(d("2024-05-15"), d("2026-12-24"), 12)).toEqual({ start: d("2026-05-15"), end: d("2027-05-14") });
    expect(leaveCycle(d("2024-05-15"), d("2027-05-15"), 36).start).toEqual(d("2027-05-15"));
    expect(leaveCycle(d("2024-02-29"), d("2025-02-28"), 12).start).toEqual(d("2025-02-28"));
    expect(leaveCycle(d("2027-02-01"), d("2026-12-24"), 12).start).toEqual(d("2027-02-01"));
  });
  it("takes off approved leave of this cycle only", () => {
    const records = [
      { type: "ANNUAL" as const, status: "APPROVED" as const, startDate: d("2026-06-01"), days: 4 },
      { type: "ANNUAL" as const, status: "APPROVED" as const, startDate: d("2026-05-01"), days: 9 },
      { type: "ANNUAL" as const, status: "REQUESTED" as const, startDate: d("2026-12-28"), days: 2 },
      { type: "SICK" as const, status: "APPROVED" as const, startDate: d("2024-07-01"), days: 1.5 },
    ];
    const [annual, sick, family] = leaveBalances(d("2024-05-15"), records, legalMinimum(5), d("2026-12-24"));
    expect(annual).toMatchObject({ allowed: 15, used: 4, left: 11 });
    expect(sick).toMatchObject({ allowed: 30, used: 1.5, left: 28.5, until: d("2027-05-14") });
    expect(family.left).toBe(3);
  });
});

describe("unpaid leave in a pay period", () => {
  const january = { start: d("2027-01-01"), end: d("2027-01-31") };
  it("works out the share of the month's pay", () => {
    // January 2027 has 21 weekdays.
    const u = unpaidLeaveInPeriod([{ startDate: d("2027-01-04"), endDate: d("2027-01-05"), days: 2 }], january, 5);
    expect(u.days).toBe(2);
    expect(u.share).toBeCloseTo(2 / 21);
  });
  it("only counts the part inside the period", () => {
    expect(unpaidLeaveInPeriod([{ startDate: d("2027-01-28"), endDate: d("2027-02-03"), days: 5 }], january, 5).days).toBe(2);
    expect(unpaidLeaveInPeriod([{ startDate: d("2027-02-08"), endDate: d("2027-02-09"), days: 2 }], january, 5).days).toBe(0);
  });
});
