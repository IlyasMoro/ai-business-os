import { test, expect, type Page } from "@playwright/test";
import { createCustomer, randomSuffix, waitForHydration } from "./fixtures";

const today = () => new Date().toISOString().slice(0, 10);

/** A sent invoice for one line; returns its address. */
async function sentInvoice(page: Page, customer: string, amount: string) {
  await page.goto("/dashboard/invoicing/new");
  await page.selectOption('select[name="customerId"]', { label: customer });
  await page.getByRole("button", { name: "Create invoice" }).click();
  await page.waitForURL(/\/dashboard\/invoicing\/(?!new$)[^/]+$/, { timeout: 45000 });
  await page.fill('input[name="description"]', "Consulting");
  await page.fill('input[name="quantity"]', "1");
  await page.fill('input[name="unitPrice"]', amount);
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByText(/^Total: /)).not.toHaveText(/Total: R\s0\.00/, { timeout: 45000 });
  await waitForHydration(page, 'select[name="status"]');
  await page.selectOption('select[name="status"]', "SENT");
  // The page itself says so once it is saved; the first option is the saved status.
  await expect(page.locator('select[name="status"] option').first()).toHaveAttribute("value", "SENT", { timeout: 45000 });
  await expect(page.getByRole("button", { name: "Record payment" })).toBeVisible();
  return page.url();
}

test("a supplier bill is an expense once, and can be paid in parts", async ({ page }) => {
  const supplier = "Landlord " + randomSuffix();
  await page.goto("/dashboard/procurement/suppliers");
  await page.fill('input[name="name"]', supplier);
  await page.getByRole("button", { name: "Add supplier" }).click();
  await expect(page.getByText(supplier).first()).toBeVisible({ timeout: 45000 });

  await page.goto("/dashboard/accounting/bills/new");
  await waitForHydration(page, 'input[name="totalAmount"]');
  await page.selectOption('select[name="supplierId"]', { label: supplier });
  await page.fill('input[name="reference"]', "R-77");
  await page.fill('input[name="category"]', "Rent");
  await page.fill('input[name="totalAmount"]', "4321");
  await page.locator('form:has(input[name="totalAmount"]) button[type="submit"]').click();
  await page.waitForURL(/\/bills\/(?!new)[^/]+$/, { timeout: 45000 });

  await page.fill('input[name="amount"]', "1000");
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page.locator('input[name="amount"]')).toHaveValue("3321", { timeout: 45000 });

  // One expense of the full amount; the part payment adds nothing.
  await page.goto("/dashboard/accounting?q=" + encodeURIComponent(supplier));
  await expect(page.getByRole("row", { name: /4,321\.00/ })).toHaveCount(1);
  await expect(page.getByRole("row", { name: /1,000\.00/ })).toHaveCount(0);
  await page.goto("/dashboard/accounting/bills");
  await expect(page.getByRole("row", { name: new RegExp(supplier) }).filter({ hasText: "3,321.00" }).first()).toBeVisible();

  // The same invoice number of this supplier is refused.
  await page.goto("/dashboard/accounting/bills/new");
  await waitForHydration(page, 'input[name="totalAmount"]');
  await page.selectOption('select[name="supplierId"]', { label: supplier });
  await page.fill('input[name="reference"]', "r-77");
  await page.fill('input[name="category"]', "Rent");
  await page.fill('input[name="totalAmount"]', "4321");
  await page.locator('form:has(input[name="totalAmount"]) button[type="submit"]').click();
  await expect(page.getByText(/is already here as BILL/)).toBeVisible({ timeout: 45000 });
});

test("bank lines find their payment, get booked, and can be undone", async ({ page }) => {
  const customer = "Bankpayer " + randomSuffix();
  await createCustomer(page, customer);
  const invoice = await sentInvoice(page, customer, "987.65");
  const number = (await page.getByText(/INV\d{4}/).first().textContent())!.match(/INV\d{4}/)![0];
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByText("PAID").first()).toBeVisible({ timeout: 45000 });

  await page.goto("/dashboard/accounting/bank");
  await page.fill('input[name="name"]', "FNB " + randomSuffix());
  await page.getByRole("button", { name: "Add account" }).click();
  const file = page.locator('input[type="file"]');
  await expect(file).toBeAttached({ timeout: 45000 });
  await waitForHydration(page, 'input[type="file"]');
  const csv = `Date,Description,Amount,Balance\n${today()},EFT ${number} ${customer},987.65,5987.65\n${today()},ENGEN FUEL CARD,-450.00,5537.65\n`;
  await file.setInputFiles({ name: "bank.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText("ENGEN FUEL CARD")).toBeVisible({ timeout: 45000 });

  await page.getByRole("button", { name: /^Match/ }).first().click();
  await expect(page.getByText(new RegExp(`EFT ${number}`))).toHaveCount(0, { timeout: 45000 });

  // Fuel was not in the books yet.
  await page.locator('input[name="category"]').first().fill("Fuel");
  await page.getByRole("button", { name: "Add to the books" }).first().click();
  await expect(page.getByText("ENGEN FUEL CARD")).toHaveCount(0, { timeout: 45000 });
  await page.goto("/dashboard/accounting?q=Fuel");
  await expect(page.getByRole("row", { name: /450\.00/ }).first()).toBeVisible();

  // A payment that is on the bank statement can't be taken out.
  await page.goto(invoice);
  page.on("dialog", (d) => d.accept());
  await waitForHydration(page, 'button[aria-label="Delete"]');
  await page.getByRole("button", { name: "Delete" }).last().click();
  await expect(page.getByText(/is matched with R\s987\.65 on your bank statement/)).toBeVisible({ timeout: 45000 });

  // The same file again adds nothing.
  await page.goto("/dashboard/accounting/bank");
  await waitForHydration(page, 'input[type="file"]');
  await page.locator('input[type="file"]').setInputFiles({ name: "bank.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  await expect(page.getByText(/already/i).first()).toBeVisible({ timeout: 45000 });
});

test("who owes you, the statement, and the reports balance", async ({ page }) => {
  const customer = "Debtor " + randomSuffix();
  await createCustomer(page, customer);
  await sentInvoice(page, customer, "1500");
  await page.goto("/dashboard/invoicing/owed");
  const row = page.getByRole("row", { name: new RegExp(customer) });
  await expect(row).toContainText("1,500.00");
  const pdf = await page.request.get((await row.getByRole("link", { name: /Statement/ }).getAttribute("href"))!);
  expect([pdf.status(), pdf.headers()["content-type"]]).toEqual([200, "application/pdf"]);

  for (const view of ["profit", "balance", "trial"]) {
    await page.goto(`/dashboard/accounting/statements?view=${view}`);
    await expect(page.getByText(/does not balance|out of balance/i)).toHaveCount(0);
    const report = await page.request.get(`/api/reports/books?view=${view}`);
    expect([report.status(), report.headers()["content-type"]]).toEqual([200, "application/pdf"]);
  }
  const csv = await (await page.request.get("/api/reports/books?format=csv")).text();
  const sums = csv.trim().split("\n").slice(1).reduce((s, l) => { const c = l.split(","); return [s[0] + Number(c.at(-2) || 0), s[1] + Number(c.at(-1) || 0)]; }, [0, 0]);
  expect(sums[0]).toBeGreaterThan(0);
  expect(sums[0]).toBeCloseTo(sums[1], 2);
});

test("a repeat invoice makes its invoice once", async ({ page }) => {
  const customer = "Monthly " + randomSuffix();
  await createCustomer(page, customer);
  await page.goto("/dashboard/invoicing/repeat/new");
  await waitForHydration(page, 'input[name="nextDate"]');
  await page.selectOption('select[name="customerId"]', { label: customer });
  await page.fill('input[name="nextDate"]', today());
  await page.getByLabel("Description, line 1").fill("Cleaning");
  await page.getByLabel("Price, line 1").fill("850");
  await page.locator('form:has(input[name="nextDate"]) button[type="submit"]').click();
  await page.waitForURL(/\/repeat(\/(?!new)[^/]+|\?.*)?$/, { timeout: 45000 });
  await page.goto("/dashboard/invoicing/repeat");
  await expect(page.getByText(customer).first()).toBeVisible();
  await page.getByRole("button", { name: "Make it now" }).first().click();
  await expect(async () => {
    await page.goto("/dashboard/invoicing?q=" + encodeURIComponent(customer));
    await expect(page.getByText("850.00").first()).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 45000 });
});
