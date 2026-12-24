import { describe, expect, it } from "vitest";
import { estimateDeductions, taxYearFor } from "./payroll-tax";

const year = taxYearFor("2026-12-31")!;

describe("payroll tax estimate", () => {
  it("joins every bracket to the next without a jump", () => {
    for (let i = 1; i < year.brackets.length; i++) {
      const [a, b] = [year.brackets[i - 1], year.brackets[i]];
      expect(Math.abs(a.base + (b.over - a.over) * a.rate - b.base)).toBeLessThan(1);
    }
  });
  it("charges nothing up to SARS's yearly thresholds", () => {
    expect(estimateDeductions(year, 99_000 / 12, "under65", 0).paye).toBe(0);
    expect(estimateDeductions(year, 153_250 / 12, "65to74", 0).paye).toBe(0);
    expect(estimateDeductions(year, 171_300 / 12, "75plus", 0).paye).toBeCloseTo(0, 0);
    expect(estimateDeductions(year, 8_500, "under65", 0).paye).toBe(45);
  });
  it("works out a middle salary", () => {
    // R30,000 a month is R360,000: 44,118 + 26% of 114,900 = 73,992, less 17,820, over 12.
    expect(estimateDeductions(year, 30_000, "under65", 0)).toEqual({ paye: 4681, uif: 177.12 });
  });
  it("takes medical credits off, never below zero", () => {
    expect(estimateDeductions(year, 30_000, "under65", 3).paye).toBe(4681 - 376 - 376 - 254);
    expect(estimateDeductions(year, 9_000, "under65", 4).paye).toBe(0);
  });
  it("charges 1% UIF up to the ceiling", () => {
    expect(estimateDeductions(year, 10_000, "under65", 0).uif).toBe(100);
    expect(estimateDeductions(year, 90_000, "under65", 0).uif).toBe(177.12);
  });
  it("gives no estimate for a year it has no tables for", () => {
    expect(taxYearFor("2027-03-31")).toBeNull();
    expect(taxYearFor("2026-02-28")).toBeNull();
  });
});
