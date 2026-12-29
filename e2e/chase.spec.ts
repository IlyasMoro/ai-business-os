import { test, expect } from "@playwright/test";
import { randomSuffix, selectAndSave } from "./fixtures";

test("a late customer gets a ready WhatsApp message, and is not asked twice", async ({ page, context }) => {
  const name = "Late Customer " + randomSuffix();
  await page.goto("/dashboard/crm/new");
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="phone"]', "082 123 4567");
  await page.getByRole("button", { name: "Create customer" }).click();
  await page.waitForURL(/\/dashboard\/crm\/(?!new$)[^/]+$/, { timeout: 45000 });

  await page.goto("/dashboard/invoicing/new");
  await page.selectOption('select[name="customerId"]', { label: name });
  const due = new Date(Date.now() - 12 * 86_400_000).toISOString().slice(0, 10);
  await page.locator('input[name="dueDate"]').fill(due);
  await page.getByRole("button", { name: "Create invoice" }).click();
  await page.waitForURL(/\/dashboard\/invoicing\/(?!new$)[^/]+$/, { timeout: 45000 });
  await page.fill('input[name="description"]', "Catering");
  await page.fill('input[name="quantity"]', "1");
  // The biggest amount, so it is on top of the list.
  await page.fill('input[name="unitPrice"]', "987654");
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByText("Total: R 987,654.00", { exact: true })).toBeVisible({ timeout: 45000 });
  await selectAndSave(page, 'select[name="status"]', "SENT");

  await context.route(/wa\.me|whatsapp\.com/, (route) => route.fulfill({ status: 200, body: "ok" }));
  await page.goto("/dashboard/invoicing/owed?all=1");
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toContainText("12 days late");
  await row.getByRole("button", { name: "Message" }).click();
  await expect(row.getByRole("textbox")).toHaveValue(new RegExp(`Hello ${name}.*12 days late`));
  const [chat] = await Promise.all([context.waitForEvent("page"), row.getByRole("button", { name: "WhatsApp" }).click()]);
  await expect.poll(() => decodeURIComponent(chat.url())).toContain("wa.me/27821234567?text=Hello");
  await expect(row).toContainText("Asked", { timeout: 15000 });
});
