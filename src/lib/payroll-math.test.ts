import { describe, it, expect } from "vitest";
import { computeNetPay, computePayrollRunTotal, nextPeriod } from "@/lib/payroll-math";

describe("computeNetPay", () => {
  it("subtracts deductions from gross pay", () => {
    expect(computeNetPay(5000, 750)).toBe(4250);
  });

  it("returns the full gross pay when deductions are zero", () => {
    expect(computeNetPay(5000, 0)).toBe(5000);
  });

  it("handles deductions equal to gross pay", () => {
    expect(computeNetPay(1000, 1000)).toBe(0);
  });
});

describe("computePayrollRunTotal", () => {
  it("returns 0 for an empty list", () => {
    expect(computePayrollRunTotal([])).toBe(0);
  });

  it("sums net pay across payroll items", () => {
    expect(
      computePayrollRunTotal([{ netPay: 4250 }, { netPay: 3800 }, { netPay: 5000 }])
    ).toBe(13050);
  });

  it("handles a single item", () => {
    expect(computePayrollRunTotal([{ netPay: 4250 }])).toBe(4250);
  });
});

describe("pay periods", () => {
  const day = (d: string) => new Date(d);
  it("follows a whole month with the next whole month", () => {
    expect(nextPeriod(day("2027-01-01"), day("2027-01-31"))).toEqual({ start: day("2027-02-01"), end: day("2027-02-28") });
    expect(nextPeriod(day("2026-12-01"), day("2026-12-31"))).toEqual({ start: day("2027-01-01"), end: day("2027-01-31") });
  });
  it("still sees a whole month when the dates carry a time", () => {
    expect(nextPeriod(day("2026-11-01T09:30:00Z"), day("2026-11-30T09:30:00Z"))).toEqual({ start: day("2026-12-01"), end: day("2026-12-31") });
  });
  it("follows two weeks with two weeks", () => {
    expect(nextPeriod(day("2026-12-01"), day("2026-12-14"))).toEqual({ start: day("2026-12-15"), end: day("2026-12-28") });
  });
});
