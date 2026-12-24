import { test, expect } from "@playwright/test";
import { randomSuffix, waitForHydration } from "./fixtures";

test("create a payroll run", async ({ page }) => {
  await page.goto("/dashboard/payroll/new");
  await page.getByRole("button", { name: "Create payroll run" }).click();
  await page.waitForURL(/\/dashboard\/payroll\/(?!new$)[^/]+$/, { timeout: 45000 });

  await page.goto("/dashboard/payroll");
  await expect(page.getByText("No payroll runs yet")).not.toBeVisible();
});

test("download a payslip and copy a run's items into a new period", async ({ page }) => {
  const employeeName = "Payroll Employee " + randomSuffix();

  await page.goto("/dashboard/hr/new");
  await page.fill('input[name="name"]', employeeName);
  await page.fill('input[name="salary"]', "60000");
  await page.getByRole("button", { name: "Create employee" }).click();
  await page.waitForURL(/\/dashboard\/hr\/(?!new$)[^/]+$/, { timeout: 45000 });

  await page.goto("/dashboard/payroll/new");
  await page.getByRole("button", { name: "Create payroll run" }).click();
  await page.waitForURL(/\/dashboard\/payroll\/(?!new$)[^/]+$/, { timeout: 45000 });

  await waitForHydration(page, 'select[name="employeeId"]');
  await page.selectOption('select[name="employeeId"]', { label: employeeName });
  // The employee's salary is filled in, and PAYE and UIF come from it.
  await expect(page.locator('input[name="grossPay"]')).toHaveValue("60000");
  await page.getByRole("button", { name: "Use this amount" }).click();
  await expect(page.locator('input[name="deductions"]')).not.toHaveValue("0");
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByText(employeeName).first()).toBeVisible({ timeout: 45000 });

  const payslipLink = page.getByRole("link", { name: /Payslip/i });
  const payslipHref = await payslipLink.getAttribute("href");
  const payslipResponse = await page.request.get(payslipHref!);
  expect(payslipResponse.status()).toBe(200);
  expect(payslipResponse.headers()["content-type"]).toBe("application/pdf");

  await page.getByRole("button", { name: "Copy to new run" }).click();
  await page.waitForURL(/\/dashboard\/payroll\/(?!new$)[^/]+$/, { timeout: 45000 });
  await expect(page.getByText(employeeName).first()).toBeVisible({ timeout: 45000 });
});

test("paying a run locks it and books the wages in Accounting", async ({ page }) => {
  const employeeName = "Paid Employee " + randomSuffix();
  await page.goto("/dashboard/hr/new");
  await page.fill('input[name="name"]', employeeName);
  await page.fill('input[name="salary"]', "12345");
  await page.locator('form button[type="submit"]').last().click();
  await page.waitForURL(/\/dashboard\/hr\/(?!new$)[^/]+$/, { timeout: 45000 });

  await page.goto("/dashboard/payroll/new");
  await page.getByRole("button", { name: "Create payroll run" }).click();
  await page.waitForURL(/\/dashboard\/payroll\/(?!new$)[^/]+$/, { timeout: 45000 });
  await waitForHydration(page, 'select[name="employeeId"]');
  await page.selectOption('select[name="employeeId"]', { label: employeeName });
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByText(/Gross R\s12,345\.00/)).toBeVisible({ timeout: 45000 });

  await page.selectOption('select[name="status"]', "PAID");
  await expect(page.getByText("Paid runs are locked.")).toBeVisible({ timeout: 45000 });
  await expect(page.getByRole("button", { name: "Add item" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);

  // The expense is there, says where it comes from, and can't be deleted.
  const run = page.url();
  await page.getByRole("link", { name: "Accounting", exact: true }).last().click();
  await page.waitForURL(/accounting\?q=Wages/);
  await page.getByRole("row", { name: /12,345\.00/ }).first().getByRole("link").first().click();
  await expect(page.getByText("Booked by a paid payroll run")).toBeVisible({ timeout: 45000 });
  await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);

  await page.goto(run);
  await waitForHydration(page, 'select[name="status"]');
  await page.selectOption('select[name="status"]', "PROCESSED");
  await expect(page.getByRole("button", { name: "Add item" })).toBeVisible({ timeout: 45000 });
  await page.goto("/dashboard/accounting?q=Wages");
  await expect(page.getByRole("row", { name: /12,345\.00/ })).toHaveCount(0);
});
