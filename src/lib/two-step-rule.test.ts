import { describe, expect, it } from "vitest";
import { opensWithoutTwoSteps, twoStepState } from "./two-step-rule";

const now = new Date("2026-12-27T10:00:00Z");
const owner = { role: "OWNER" as const, twoFactorEnabledAt: null, twoStepDueAt: null };

describe("two step sign in for owners and admins", () => {
  it("gives a week from the first time they are told", () => {
    expect(twoStepState(owner, true, now)).toEqual({ kind: "tell", due: new Date("2027-01-03T10:00:00Z") });
    expect(twoStepState({ ...owner, twoStepDueAt: new Date("2027-01-01") }, true, now).kind).toBe("soon");
    expect(twoStepState({ ...owner, twoStepDueAt: new Date("2026-12-27T09:59:00Z") }, true, now).kind).toBe("now");
  });
  it("leaves employees, people who have it and companies that switched it off alone", () => {
    expect(twoStepState({ ...owner, role: "EMPLOYEE", twoStepDueAt: new Date(0) }, true, now).kind).toBe("fine");
    expect(twoStepState({ ...owner, twoFactorEnabledAt: now, twoStepDueAt: new Date(0) }, true, now).kind).toBe("fine");
    expect(twoStepState({ ...owner, twoStepDueAt: new Date(0) }, false, now).kind).toBe("fine");
  });
  it("keeps only My account open, and only for looking", () => {
    expect(opensWithoutTwoSteps("/dashboard/account", false)).toBe(true);
    expect(opensWithoutTwoSteps("/dashboard/account", true)).toBe(false);
    expect(opensWithoutTwoSteps("/dashboard/account/x", false)).toBe(false);
    expect(opensWithoutTwoSteps("/api/export/backup", false)).toBe(false);
    expect(opensWithoutTwoSteps(null, false)).toBe(false);
  });
});
