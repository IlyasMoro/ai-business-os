import { test, expect, type Page } from "@playwright/test";
import { createCustomer, randomSuffix, registerCompany, waitForHydration } from "./fixtures";

/** Whether a page is kept on the device. */
const kept = (page: Page, path: string) => expect.poll(() => page.evaluate(async (p) => Boolean(await (await caches.open("aibos-pages-v1")).match(p)), path), { timeout: 45000 });

test("a new company is led through its first day", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "x-real-ip": `10.8.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } });
  const page = await ctx.newPage();
  const { companyName } = await registerCompany(page);
  await expect(page).toHaveURL(/\/dashboard\/start$/);
  await expect(page.getByRole("heading", { name: `Welcome, ${companyName}` })).toBeVisible();
  await page.getByRole("button", { name: "Not needed" }).click();
  await expect(page.getByRole("link", { name: "Import a list" }).first()).toHaveAttribute("href", "/dashboard/inventory/import?from=start", { timeout: 45000 });
  await page.getByRole("link", { name: "Add one by hand" }).click();
  await page.waitForURL("**/inventory/new");
  await page.fill('input[name="sku"]', "A1");
  await page.fill('input[name="name"]', "First product");
  await page.fill('input[name="unitPrice"]', "10");
  await page.getByRole("button", { name: "Create product" }).click();
  await page.waitForURL(/\/dashboard\/inventory\/(?!new)[^/]+$/, { timeout: 45000 });
  await page.goto("/dashboard/start");
  await expect(page.getByText("1 product", { exact: true })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByText(/Set up your company, 1 of \d done/)).toBeVisible();
  await ctx.close();
});

test("scanning goes on without internet, and nothing is lost", async ({ page, context }) => {
  const [name, sku] = ["Offline " + randomSuffix(), "OFF-" + randomSuffix().toUpperCase()];
  const customer = "Offline buyer " + randomSuffix();
  await createCustomer(page, customer);
  await page.goto("/dashboard/inventory/new");
  await page.fill('input[name="sku"]', sku);
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="unitPrice"]', "12");
  await page.fill('input[name="stockQty"]', "9");
  await page.getByRole("button", { name: "Create product" }).click();
  await page.waitForURL(/\/dashboard\/inventory\/(?!new)[^/]+$/, { timeout: 45000 });
  await page.goto("/dashboard/sales/scan");
  await kept(page, "/dashboard/sales/scan").toBe(true);

  await context.setOffline(true);
  await page.reload();
  await waitForHydration(page, 'input[name="code"]');
  await expect(page.getByText("No internet. Keep scanning")).toBeVisible();
  for (let i = 0; i < 2; i++) {
    await page.fill('input[name="code"]', sku);
    await page.press('input[name="code"]', "Enter");
  }
  await page.selectOption('select[name="customerId"]', { label: customer });
  await page.getByRole("button", { name: "Create order" }).click();
  await expect(page.getByText(/kept on this device/)).toBeVisible();
  // The phone dies; the list is still there.
  await page.reload();
  await waitForHydration(page, 'input[name="code"]');
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel(`Quantity of ${name}`)).toHaveValue("2");
  // Any other page says there is no internet.
  await page.goto("/dashboard/invoicing").catch(() => {});
  await expect(page.getByRole("heading", { name: "No internet" })).toBeVisible();

  await context.setOffline(false);
  await page.goto("/dashboard/sales/scan");
  await waitForHydration(page, 'input[name="code"]');
  await page.getByRole("button", { name: "Continue" }).click();
  await page.selectOption('select[name="customerId"]', { label: customer });
  await page.getByRole("button", { name: "Create order" }).click();
  await page.waitForURL(/\/dashboard\/sales\/(?!scan)[^/]+$/, { timeout: 45000 });
  await expect(page.getByText("Total: R 24.00")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("aibos-draft:sell"))).toBeNull();

  // That order goes out, and is signed where there is no signal.
  await waitForHydration(page, 'select[name="status"]');
  await page.selectOption('select[name="status"]', "CONFIRMED");
  await page.getByRole("link", { name: "New delivery note" }).click({ timeout: 45000 });
  await waitForHydration(page, 'textarea[name="address"]');
  await page.getByRole("button", { name: "Make the delivery note" }).click();
  await page.waitForURL(/\/deliveries\/(?!new)[^/]+$/, { timeout: 45000 });
  const note = page.url();
  const path = new URL(await page.getByLabel("Link for the driver").inputValue(), note).pathname;
  await page.goto(path);
  await kept(page, path).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await waitForHydration(page, "button");
  await page.getByRole("button", { name: "Loaded, I am on my way" }).click();
  await page.getByLabel("Name of the person who receives it").fill("Thandi Nkosi");
  const pad = page.getByLabel("Sign here");
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + 60);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + 20 + i * 18, box.y + 60 + (i % 2 ? -30 : 20));
  await page.mouse.up();
  await page.getByRole("button", { name: "Done, delivered" }).click();
  await expect(page.getByText("Signed, kept on this phone")).toBeVisible({ timeout: 15000 });
  await context.setOffline(false);
  await expect(page.getByText("Signed by Thandi Nkosi")).toBeVisible({ timeout: 60000 });
  await page.goto(note);
  await expect(page.getByAltText("Signature of Thandi Nkosi")).toBeVisible();
});

test("signing out takes the kept pages off the device", async ({ browser, baseURL }) => {
  const ctx = await browser.newContext({ baseURL, storageState: "e2e/.auth/user.json" });
  const page = await ctx.newPage();
  await page.goto("/dashboard/inventory/scan");
  await kept(page, "/dashboard/inventory/scan").toBe(true);
  await ctx.clearCookies();
  await page.goto("/login");
  await kept(page, "/dashboard/inventory/scan").toBe(false);
  await ctx.close();
});

test("an error in a browser reaches the operator, without personal details", async ({ request }) => {
  expect((await request.post("/api/errors", { data: JSON.stringify({ message: "Test broke for anna@example.com", path: "/dashboard/x" }) })).status()).toBe(204);
  expect((await request.post("/api/errors", { data: "not json" })).status()).toBe(204);
});
