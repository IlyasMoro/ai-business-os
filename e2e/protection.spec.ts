import "dotenv/config";
import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { createHmac } from "node:crypto";
import { deleteCompanyByName } from "./db-cleanup";
import { registerCompany } from "./fixtures";

async function sql(text: string, values: unknown[] = []) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(text, values)).rows;
  } finally {
    await client.end();
  }
}

/** The code an authenticator app would show for this key. */
function codeFor(secret: string, at = Date.now()) {
  const bits = [...secret.replace(/\s/g, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const step = Buffer.alloc(8);
  step.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const mac = createHmac("sha1", key).update(step).digest();
  return String((mac.readUInt32BE(mac[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

test("no other website can show AIBOS in a frame, and pages run only our own scripts", async ({ page, request }) => {
  for (const path of ["/", "/login", "/dashboard"]) {
    const headers = (await request.get(path)).headers();
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
  }
  expect((await request.get("/f/any")).headers()["x-frame-options"]).toBeUndefined();

  const blocked: string[] = [];
  page.on("console", (m) => m.text().includes("Content Security Policy") && blocked.push(m.text()));
  await page.goto("/dashboard/crm");
  expect(blocked).toEqual([]);
  // A script that got into the page anyway does nothing.
  const ran = await page.evaluate(() => {
    const box = document.createElement("div");
    box.innerHTML = `<img src="data:," onerror="window.__stolen = true">`;
    document.body.append(box);
    return new Promise((done) => setTimeout(() => done("__stolen" in window), 300));
  });
  expect(ran).toBe(false);
});

test.describe("a new company", () => {
  // An address of its own: sign ups are limited per visitor.
  test.use({ storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "x-real-ip": "203.0.113.77" } });

  test("weak passwords are refused, and an owner needs two steps after a week", async ({ page }) => {
    await page.goto("/register");
    await page.fill('input[name="companyName"]', "Weak Co");
    await page.fill('input[name="name"]', "Weak Person");
    await page.fill('input[name="email"]', "weak@example.com");
    await page.fill('input[name="password"]', "Password123!");
    await page.locator('form:has(input[name="companyName"]) button[type="submit"]').click();
    await expect(page.getByText("too easy to guess")).toBeVisible();

    const { email, companyName } = await registerCompany(page);
    await page.goto("/dashboard");
    await expect(page.getByText("Switch on two step sign in before")).toBeVisible();

    await sql(`UPDATE "User" SET "twoStepDueAt" = now() - interval '1 minute' WHERE email = $1`, [email]);
    await page.goto("/dashboard/crm");
    await expect(page).toHaveURL(/\/dashboard\/account/);
    await expect(page.getByText("Switch on two step sign in to go on")).toBeVisible();
    // Files are closed too, whatever page the request claims to come from.
    const file = await page.request.get("/api/export/customers", { headers: { "x-pathname": "/dashboard/account" }, maxRedirects: 0 });
    expect(file.status()).toBe(307);

    await page.getByRole("button", { name: "Set up two step sign in" }).click();
    const key = (await page.locator("p.font-mono").first().textContent())!;
    await page.getByLabel("6 digit code").fill(codeFor(key));
    await page.getByRole("button", { name: "Turn on", exact: true }).click();
    await expect(page.getByText("Save these recovery codes now")).toBeVisible();
    await page.goto("/dashboard/crm");
    await expect(page).toHaveURL(/\/dashboard\/crm/);
    await deleteCompanyByName(companyName);
  });
});
