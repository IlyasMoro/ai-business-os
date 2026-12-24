import { describe, expect, it } from "vitest";
import { payrollRunOf, wagesByBranch, wagesDate, wagesId } from "./payroll-booking";

describe("wages in accounting", () => {
  it("adds up gross pay per branch", () => {
    expect(
      wagesByBranch([
        { grossPay: 100.1, branchId: "a" },
        { grossPay: 200.2, branchId: "a" },
        { grossPay: 50, branchId: null },
        { grossPay: 0, branchId: "b" },
      ])
    ).toEqual([
      { branchId: "a", amount: 300.3 },
      { branchId: null, amount: 50 },
    ]);
  });
  it("finds the run behind an expense", () => {
    expect(payrollRunOf(wagesId("run1", "branch1"))).toBe("run1");
    expect(payrollRunOf(wagesId("run1", null))).toBe("run1");
    expect(payrollRunOf("cmabc123")).toBeNull();
  });
  it("never dates wages in the future", () => {
    const [dec24, dec31, nov30] = ["2026-12-24", "2026-12-31", "2026-11-30"].map((d) => new Date(d));
    expect(wagesDate(dec31, dec24)).toEqual(dec24);
    expect(wagesDate(nov30, dec24)).toEqual(nov30);
  });
});
