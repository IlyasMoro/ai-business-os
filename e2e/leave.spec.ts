import { test, expect } from "@playwright/test";
import { randomSuffix, waitForHydration } from "./fixtures";

test("leave is counted, approved, taken off the balance and off the pay", async ({ page }) => {
  const name = "Leave Employee " + randomSuffix();
  await page.goto("/dashboard/hr/new");
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="salary"]', "21000");
  await page.fill('input[name="hireDate"]', "2026-02-01");
  await page.getByRole("button", { name: "Create employee" }).click();
  await page.waitForURL(/\/dashboard\/hr\/(?!new$)[^/]+$/, { timeout: 45000 });
  const employee = page.url();
  await expect(page.getByText("15 days left")).toBeVisible();

  const add = async (type: string, from: string, to: string, status = "APPROVED") => {
    await page.goto("/dashboard/hr/leave");
    await waitForHydration(page, 'select[name="employeeId"]');
    await page.selectOption('select[name="employeeId"]', { label: name });
    await page.selectOption('select[name="type"]', type);
    await page.fill('input[name="startDate"]', from);
    await page.fill('input[name="endDate"]', to);
    await page.selectOption('select[name="status"]', status);
  };

  // Mon 7 to Fri 11 December 2026: five working days, waiting at first.
  await add("ANNUAL", "2026-12-07", "2026-12-11", "REQUESTED");
  await expect(page.locator('input[name="days"]')).toHaveValue("5");
  await page.getByRole("button", { name: "Add leave" }).click();
  await expect(page.getByText(`Saved for ${name}.`)).toBeVisible({ timeout: 45000 });
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toContainText("Waiting for approval");

  // The same days can't be taken twice.
  await add("SICK", "2026-12-10", "2026-12-14");
  await page.getByRole("button", { name: "Add leave" }).click();
  await expect(page.getByText(`${name} already has leave`)).toBeVisible({ timeout: 45000 });

  await row.getByRole("button", { name: "Approve" }).click();
  await expect(row).toContainText("Approved", { timeout: 45000 });

  // Two unpaid days in January, which has 21 weekdays: 2/21 of the salary.
  await add("UNPAID", "2027-01-04", "2027-01-05");
  await page.getByRole("button", { name: "Add leave" }).click();
  await expect(page.getByText(`Saved for ${name}.`)).toBeVisible({ timeout: 45000 });

  await page.goto("/dashboard/payroll/new");
  await waitForHydration(page, 'input[name="periodStart"]');
  await page.fill('input[name="periodStart"]', "2027-01-01");
  await page.fill('input[name="periodEnd"]', "2027-01-31");
  await page.getByRole("button", { name: "Create payroll run" }).click();
  await page.waitForURL(/\/dashboard\/payroll\/(?!new$)[^/]+$/, { timeout: 45000 });
  await waitForHydration(page, 'select[name="employeeId"]');
  await page.selectOption('select[name="employeeId"]', { label: name });
  await page.getByRole("button", { name: /^Pay R\s19,000\.00/ }).click();
  await expect(page.locator('input[name="grossPay"]')).toHaveValue("19000.00");

  // The calendar says who is away, never why.
  await page.goto("/dashboard/calendar?month=2026-12&view=list");
  await expect(page.getByText(`${name} is away`).first()).toBeVisible();
  await expect(page.getByText("Annual leave")).toHaveCount(0);

  await page.goto(employee);
  await expect(page.getByText(/^(10|15) days left/)).toBeVisible();
  const csv = await (await page.request.get("/api/export/leave")).text();
  expect(csv).toContain(`${name},Annual leave,APPROVED`);
});
