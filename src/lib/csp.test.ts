import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contentRules, THEME_SCRIPT_HASH } from "./csp";

describe("browser rules", () => {
  it("knows the theme script in the root layout", () => {
    const script = /const THEME_INIT_SCRIPT = `([\s\S]*?)`;/.exec(readFileSync("src/app/layout.tsx", "utf8"))![1];
    expect(`sha256-${createHash("sha256").update(script).digest("base64")}`).toBe(THEME_SCRIPT_HASH);
  });
  it("lets nobody frame the app, except a company's own lead form", () => {
    expect(contentRules("/dashboard", "abc")).toContain("frame-ancestors 'none'");
    expect(contentRules("/login", null)).toContain("frame-ancestors 'none'");
    expect(contentRules("/f/token", null)).toContain("frame-ancestors *");
    expect(contentRules("/foo", null)).toContain("frame-ancestors 'none'");
  });
  it("runs only its own scripts once signed in", () => {
    const rule = contentRules("/dashboard", "abc").split("; ").find((x) => x.startsWith("script-src"))!;
    expect(rule).toContain("'nonce-abc'");
    expect(rule).not.toContain("unsafe-inline");
  });
});
