import { describe, expect, it } from "vitest";
import { suggestBranchCode } from "./branch-code";

describe("suggestBranchCode", () => {
  it("makes a short code from the name", () => {
    expect(suggestBranchCode("Cape Town")).toBe("CPT");
    expect(suggestBranchCode("Athlone")).toBe("ATH");
    expect(suggestBranchCode("Bellville")).toBe("BLV");
    expect(suggestBranchCode("Éa")).toBe("EA");
    expect(suggestBranchCode("123")).toBe("");
  });
  it("adds a number when the code is taken", () => {
    expect(suggestBranchCode("Cape Town", ["cpt", "CPT2"])).toBe("CPT3");
  });
});
