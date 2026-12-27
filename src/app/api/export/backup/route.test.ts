import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* The backup promises every business record a company owns. A new model with
   a companyId has to be added to it, or listed here with the reason why not. */
const LEFT_OUT: Record<string, string> = {
  AiUsage: "a monthly request counter",
  AiTopUp: "billing, kept by Stripe",
  GoogleIntegration: "a live sign-in to a Google account",
  AuditSeal: "only means something inside this database",
  BillPayment: "saved inside its supplier bill",
  DuplicateDismissal: "hidden suggestions, not a business record",
};

describe("company backup", () => {
  it("covers every model that belongs to a company", () => {
    const schema = readFileSync("prisma/schema.prisma", "utf8");
    const route = readFileSync("src/app/api/export/backup/route.ts", "utf8");
    const owned = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)].filter(([, , body]) => /^\s+companyId\s/m.test(body)).map(([, name]) => name);
    expect(owned.length).toBeGreaterThan(40);
    const missing = owned.filter((name) => !(name in LEFT_OUT) && !route.includes(`db.${name[0].toLowerCase()}${name.slice(1)}.find`));
    expect(missing).toEqual([]);
  });
});
