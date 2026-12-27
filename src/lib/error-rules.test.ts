import { describe, expect, it } from "vitest";
import { cleanMessage, cleanPlace, cleanStack, fingerprint, isNoise } from "./error-rules";

describe("error alarm", () => {
  it("keeps personal details out", () => {
    expect(cleanMessage("No row for anna@shop.co.za, id 8001015009087 at postgresql://u:p@host/db")).toBe("No row for (email), id (number) at (address)");
    expect(cleanMessage("bad cmy061prg006xgl7dmj94uwdt")).toBe("bad (id)");
  });
  it("sees one place in many records, without secret links", () => {
    expect(cleanPlace("/dashboard/invoicing/cmy061prg006xgl7dmj94uwdt?error=x")).toBe("/dashboard/invoicing/[id]");
    expect(cleanPlace("/d/abc-Def_secret")).toBe("/d/[id]");
    expect(cleanPlace("/dashboard/accounting/statements")).toBe("/dashboard/accounting/statements");
  });
  it("counts the same error once", () => {
    expect(fingerprint("server", "/a", "Line 12 broke")).toBe(fingerprint("server", "/a", "Line 13 broke"));
    expect(fingerprint("server", "/a", "x")).not.toBe(fingerprint("server", "/b", "x"));
  });
  it("skips what isn't a fault", () => {
    expect(isNoise({ digest: "NEXT_REDIRECT;replace;/login" })).toBe(true);
    expect(isNoise({ message: "Failed to fetch" })).toBe(true);
    expect(isNoise({ message: "Cannot read properties of undefined" })).toBe(false);
  });
  it("keeps the lines of code only", () => {
    expect(cleanStack("Error: secret\n    at a (/x.js:1:2)\n    at b (/y.js:3:4)")).toBe("at a (/x.js:1:2)\nat b (/y.js:3:4)");
  });
});
