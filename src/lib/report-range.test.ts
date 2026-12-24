import { describe, expect, it } from "vitest";
import { MAX_REPORT_MONTHS, reportRange } from "./report-range";

const now = new Date(2026, 11, 24, 10);

describe("reportRange", () => {
  it("covers six months unless told otherwise", () => {
    const r = reportRange({}, now);
    expect(r.label).toBe("1 Jul 2026 to 31 Dec 2026");
    expect(r.months.map((m) => m.label)).toEqual(["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
    expect(reportRange({ range: "nonsense" }, now).key).toBe("6m");
  });
  it("knows the South African tax year", () => {
    expect(reportRange({ range: "tax" }, now).label).toBe("1 Mar 2026 to 31 Dec 2026");
    expect(reportRange({ range: "tax" }, new Date(2027, 1, 10)).label).toBe("1 Mar 2026 to 28 Feb 2027");
  });
  it("cuts the first and last month to the chosen days", () => {
    const r = reportRange({ from: "2026-10-15", to: "2026-12-05" }, now);
    expect(r.months).toHaveLength(3);
    expect(r.months[0].start).toEqual(new Date(2026, 9, 15));
    expect(r.months[2].end.getDate()).toBe(5);
    expect(r.query).toBe("from=2026-10-15&to=2026-12-05");
  });
  it("turns dates the wrong way round, limits the length and ignores bad dates", () => {
    expect(reportRange({ from: "2026-12-05", to: "2026-10-15" }, now).label).toBe("15 Oct 2026 to 5 Dec 2026");
    expect(reportRange({ from: "2010-01-01", to: "2026-12-24" }, now).months).toHaveLength(MAX_REPORT_MONTHS);
    expect(reportRange({ from: "2026-13-45", to: "2026-12-24" }, now).key).toBe("6m");
  });
});
