import { test, expect, type Page } from "@playwright/test";
import { deleteCompanyByName, expectAuditLogProtected } from "./db-cleanup";
import { registerCompany, waitForHydration } from "./fixtures";

// An address of its own: five new companies an hour is the limit per visitor.
test.use({ storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "x-real-ip": "10.20.30.40" } });

const CREATED = /\/dashboard\/accounting\/(?!new$)[^/]+$/;
const day = (back: number) => new Date(Date.now() - back * 86_400_000).toISOString().slice(0, 10);

async function addExpense(page: Page, amount: string, date: string) {
  await page.goto("/dashboard/accounting/new");
  await waitForHydration(page, 'input[name="amount"]');
  await page.selectOption('select[name="type"]', "EXPENSE");
  await page.fill('input[name="category"]', "Fuel");
  await page.fill('input[name="amount"]', amount);
  await page.fill('input[name="date"]', date);
  await page.getByRole("button", { name: "Create transaction" }).click();
}

test("every change is kept, fraud is pointed out and closed books stay closed", async ({ page }) => {
  test.setTimeout(240_000);
  const { companyName } = await registerCompany(page);
  try {
    // The same expense twice, and one corrected afterwards.
    await addExpense(page, "950", day(3));
    await page.waitForURL(CREATED, { timeout: 45000 });
    await addExpense(page, "950", day(2));
    await page.waitForURL(CREATED, { timeout: 45000 });

    await page.goto("/dashboard/security");
    const warning = page.getByRole("listitem").filter({ hasText: "may be booked twice" });
    await expect(warning).toContainText("Serious");
    // Home says so first, and leads back here.
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "1 serious warning to check" }).click();
    await page.waitForURL("**/dashboard/security", { timeout: 45000 });
    await warning.getByRole("link", { name: "Open" }).click();
    await page.waitForURL(/\/dashboard\/accounting\/[^/]+$/, { timeout: 45000 });
    await page.goto(`${page.url()}/edit`);
    await waitForHydration(page, 'input[name="amount"]');
    await page.fill('input[name="amount"]', "415");
    await page.getByRole("button", { name: "Save changes" }).click();
    await page.waitForURL(CREATED, { timeout: 45000 });

    // Correcting it doesn't make the warning go away by itself: the owner decides.
    await page.goto("/dashboard/security");
    await warning.getByRole("button", { name: "It's fine" }).click();
    // (A run late in the evening has a warning about working at night as well.)
    await expect(page.getByText("Decided earlier (1)")).toBeVisible({ timeout: 45000 });
    await expect(warning.getByRole("button", { name: "It's fine" })).toHaveCount(0);

    // The log has the old and the new amount, and who did it.
    await page.goto("/dashboard/security/log?entity=Transaction&action=UPDATE");
    const line = page.getByRole("listitem").filter({ hasText: "E2E Tester" }).first();
    await expect(line).toContainText(/R\s950\.00/);
    await expect(line).toContainText(/R\s415\.00/);
    await expectAuditLogProtected(companyName);

    // Rules nobody could follow are refused; closing the books works.
    await page.goto("/dashboard/security/protection");
    await waitForHydration(page, 'input[name="booksLockedUntil"]');
    await page.getByText("Payroll", { exact: true }).click();
    await page.getByRole("button", { name: "Save rules" }).click();
    await expect(page.getByText("needs a second owner or admin. Add one")).toBeVisible({ timeout: 45000 });
    await page.goto("/dashboard/security/protection");
    await waitForHydration(page, 'input[name="booksLockedUntil"]');
    await page.fill('input[name="booksLockedUntil"]', day(2));
    await page.getByRole("button", { name: "Save rules" }).click();
    await expect(page.getByText("Saved.")).toBeVisible({ timeout: 45000 });

    await addExpense(page, "10", day(2));
    await expect(page.getByText("The books are closed up to")).toBeVisible({ timeout: 45000 });
    await addExpense(page, "10", day(0));
    await page.waitForURL(CREATED, { timeout: 45000 });
  } finally {
    await deleteCompanyByName(companyName);
  }
});
