import { describe, expect, it } from "vitest";
import { passwordProblem } from "./password-rules";

describe("new passwords", () => {
  it("refuses short, common and personal ones", () => {
    for (const p of ["Ab3$xyz", "password123", "Password123!", "qwertyuiop", "1234567890", "aaaaaaaaaaaa", "P@ssw0rd2026", "iloveyou123", "abcdefghij"]) expect(passwordProblem(p), p).not.toBeNull();
    expect(passwordProblem("Synmart2026")).not.toBeNull();
    expect(passwordProblem("Mokoena2026!", ["Thabo Mokoena", "thabo@example.com"])).not.toBeNull();
    expect(passwordProblem("a".repeat(80))).toMatch(/too long/);
  });
  it("takes a few unrelated words or a random mix", () => {
    for (const p of ["river lamp nine carpet", "Tree-Kettle-49-Moon", "xK9#vLq2Rt"]) expect(passwordProblem(p), p).toBeNull();
  });
});
