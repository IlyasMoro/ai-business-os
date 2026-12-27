import { test, expect, type Page } from "@playwright/test";
import { createCustomer, randomSuffix, waitForHydration } from "./fixtures";

async function product(page: Page, name: string, barcode: string) {
  await page.goto(`/dashboard/inventory/new?barcode=${barcode}`);
  await page.fill('input[name="sku"]', "SKU-" + randomSuffix());
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="cost"]', "10");
  await page.fill('input[name="unitPrice"]', "25");
  await page.fill('input[name="stockQty"]', "20");
  await expect(page.locator('input[name="barcode"]')).toHaveValue(barcode);
  await page.getByRole("button", { name: "Create product" }).click();
  await page.waitForURL(/\/dashboard\/inventory\/(?!new)[^/]+$/, { timeout: 45000 });
}
const code = () => "60" + String(Math.floor(Math.random() * 1e11)).padStart(11, "0");
async function scan(page: Page, value: string) {
  await page.fill('input[name="code"]', value);
  await page.press('input[name="code"]', "Enter");
}

test("scan an order, deliver it, and the customer signs on the phone", async ({ page, browser, baseURL }) => {
  const [customer, name, barcode] = ["Delivery " + randomSuffix(), "Crate " + randomSuffix(), code()];
  await createCustomer(page, customer);
  await product(page, name, barcode);

  await page.goto("/dashboard/sales/scan");
  await waitForHydration(page, 'input[name="code"]');
  await scan(page, barcode);
  await scan(page, barcode);
  await scan(page, barcode);
  await expect(page.getByLabel(`Quantity of ${name}`)).toHaveValue("3");
  await page.selectOption('select[name="customerId"]', { label: customer });
  await page.getByRole("button", { name: "Create order" }).click();
  await page.waitForURL(/\/dashboard\/sales\/(?!scan)[^/]+$/, { timeout: 45000 });
  const order = page.url();
  await expect(page.getByText("Total: R 75.00")).toBeVisible();

  await waitForHydration(page, 'select[name="status"]');
  await page.selectOption('select[name="status"]', "CONFIRMED");
  await page.getByRole("link", { name: "New delivery note" }).click({ timeout: 45000 });
  await waitForHydration(page, 'textarea[name="address"]');
  await page.fill('textarea[name="address"]', "12 Main Road, Goodwood");
  await page.fill('input[name="driverName"]', "Sipho");
  await page.getByRole("button", { name: "Make the delivery note" }).click();
  await page.waitForURL(/\/deliveries\/(?!new)[^/]+$/, { timeout: 45000 });
  const note = page.url();
  const link = new URL(await page.getByLabel("Link for the driver").inputValue(), baseURL).pathname;

  // The driver: another phone, not signed in.
  const phone = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] }, viewport: { width: 390, height: 844 }, hasTouch: true });
  const d = await phone.newPage();
  await d.goto(link);
  await expect(d.getByRole("heading", { name: customer })).toBeVisible();
  await expect(d.getByText("25.00")).toHaveCount(0);
  await d.getByRole("button", { name: "Loaded, I am on my way" }).click();
  const pad = d.getByLabel("Sign here");
  await expect(pad).toBeVisible({ timeout: 45000 });
  await waitForHydration(d, "canvas");
  await expect(d.getByRole("button", { name: "Sign in the box first" })).toBeDisabled();
  await d.getByLabel(`Received of ${name}`).fill("2");
  await d.getByLabel("Remark").fill("One crate was broken");
  await d.getByLabel("Name of the person who receives it").fill("Anna Smit");
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  await d.mouse.move(box.x + 30, box.y + 80);
  await d.mouse.down();
  for (let i = 1; i <= 12; i++) await d.mouse.move(box.x + 30 + i * 20, box.y + 80 + (i % 2 ? -35 : 25));
  await d.mouse.up();
  await d.getByRole("button", { name: "Done, delivered" }).click();
  await expect(d.getByText("Signed by Anna Smit")).toBeVisible({ timeout: 45000 });
  await phone.close();

  await page.goto(note);
  await expect(page.getByAltText("Signature of Anna Smit")).toBeVisible();
  await expect(page.getByText("One crate was broken")).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
  const pdf = await page.request.get(`/api/deliveries/${note.split("/").pop()}/pdf`);
  expect([pdf.status(), pdf.headers()["content-type"]]).toEqual([200, "application/pdf"]);

  // One is still to come, and the order can't be cancelled under a signed note.
  await page.goto(order);
  await expect(page.getByRole("link", { name: "New delivery note" })).toBeVisible();
  await waitForHydration(page, 'select[name="status"]');
  await page.selectOption('select[name="status"]', "CANCELLED");
  await expect(page.getByText(/This order has a delivery note/)).toBeVisible({ timeout: 45000 });
});

test("a driver's link that doesn't exist shows nothing", async ({ page }) => {
  expect((await page.goto("/d/this-is-not-a-real-token-at-all"))?.status()).toBe(404);
});

test("scan a delivery that came short", async ({ page }) => {
  const [supplier, name, barcode] = ["Short " + randomSuffix(), "Box " + randomSuffix(), code()];
  await product(page, name, barcode);
  await page.goto("/dashboard/procurement/suppliers");
  await page.fill('input[name="name"]', supplier);
  await page.getByRole("button", { name: "Add supplier" }).click();
  await expect(page.getByText(supplier).first()).toBeVisible({ timeout: 45000 });
  await page.goto("/dashboard/procurement/new");
  await page.selectOption('select[name="supplierId"]', { label: supplier });
  await page.getByRole("button", { name: "Create purchase order" }).click();
  await page.waitForURL(/\/dashboard\/procurement\/(?!new$|suppliers$)[^/]+$/, { timeout: 45000 });
  const option = page.locator('select[name="productId"] option', { hasText: name });
  await page.selectOption('select[name="productId"]', (await option.getAttribute("value"))!);
  await page.fill('input[name="quantity"]', "4");
  await page.fill('input[name="unitCost"]', "10");
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByText("4 ×")).toBeVisible({ timeout: 45000 });
  await page.selectOption('select[name="status"]', "ORDERED");
  await page.getByRole("link", { name: "Scan delivery" }).click({ timeout: 45000 });
  await waitForHydration(page, 'input[name="code"]');
  for (let i = 0; i < 3; i++) await scan(page, barcode);
  await expect(page.getByLabel(`Received ${name}`)).toHaveValue("3");
  await page.locator('form:has(input[name="reorder"]) button[type="submit"]').last().click();
  await page.waitForURL(/\/dashboard\/procurement\/[^/]+$/, { timeout: 45000 });
  await expect(page.getByText("RECEIVED").first()).toBeVisible({ timeout: 45000 });
  // The bill is for what came, and the missing one is on a new order.
  await page.getByRole("link", { name: /^BILL/ }).click();
  await expect(page.getByText(/R\s30\.00/).first()).toBeVisible({ timeout: 45000 });
  await page.goto("/dashboard/procurement");
  await expect(page.getByText(supplier)).toHaveCount(2);
});

test("labels come as a PDF", async ({ page }) => {
  const name = "Label " + randomSuffix();
  await product(page, name, code());
  const id = page.url().split("/").pop()!;
  const res = await page.request.post("/api/products/labels", { form: { [id]: "30", price: "on" } });
  expect([res.status(), res.headers()["content-type"]]).toEqual([200, "application/pdf"]);
});
