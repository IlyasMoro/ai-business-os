import { test, expect } from "@playwright/test";
import { randomSuffix, registerCompany, waitForHydration } from "./fixtures";

test.use({ storageState: { cookies: [], origins: [] }, extraHTTPHeaders: { "x-real-ip": `10.7.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } });

test("from a paid run to the EMP201 and the IRP5 file", async ({ page }) => {
  await registerCompany(page);
  const name = `Anna ${randomSuffix()}`;
  await page.goto("/dashboard/hr/new");
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="salary"]', "20000");
  await page.getByRole("button", { name: "Create employee" }).click();
  await page.waitForURL(/\/dashboard\/hr\/(?!new$)[^/]+$/, { timeout: 45000 });
  const employee = page.url();

  await page.goto("/dashboard/payroll/new");
  await page.fill('input[name="periodStart"]', "2026-11-01");
  await page.fill('input[name="periodEnd"]', "2026-11-30");
  await page.getByRole("button", { name: "Create payroll run" }).click();
  await page.waitForURL(/\/dashboard\/payroll\/(?!new$)[^/]+$/, { timeout: 45000 });
  await waitForHydration(page, 'select[name="employeeId"]');
  await page.selectOption('select[name="employeeId"]', { label: name });
  await page.fill('input[name="paye"]', "2200");
  await page.fill('input[name="uif"]', "177.12");
  await page.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByText(/PAYE R\s2,200\.00, UIF R\s177\.12/)).toBeVisible({ timeout: 45000 });
  await page.selectOption('select[name="status"]', "PAID");
  await expect(page.getByText("Paid runs are locked.")).toBeVisible({ timeout: 45000 });

  await page.goto("/dashboard/payroll/sars");
  const row = page.getByRole("row", { name: /November 2026/ });
  await expect(row).toContainText("2,554.24");
  await row.getByRole("link", { name: "Record payment" }).click();
  await page.locator("#amount").waitFor();
  await page.getByRole("button", { name: "Record the payment" }).click();
  await expect(page.getByText("The payment to SARS is recorded.")).toBeVisible({ timeout: 45000 });
  // Only the employer's own UIF is a new cost.
  await page.goto("/dashboard/accounting?q=Employer");
  await expect(page.getByRole("row", { name: /-R\s177\.12/ })).toHaveCount(1);

  await page.goto("/dashboard/payroll/sars/company");
  await waitForHydration(page, 'input[name="payeNumber"]');
  const fill = async (v: Record<string, string>) => { for (const [k, x] of Object.entries(v)) await page.fill(`input[name="${k}"]`, x); };
  await fill({ payeNumber: "7230767892", uifNumber: "U230767891", sicCode: "46301", contactFirst: "Ilyas", contactLast: "Moro", phone: "0215550100", street: "1 Long Street", city: "Cape Town", postalCode: "8001" });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(/doesn't pass SARS's check/)).toBeVisible({ timeout: 45000 });
  await expect(page.locator('input[name="sicCode"]')).toHaveValue("46301");
  await page.fill('input[name="payeNumber"]', "7230767891");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Your SARS details are saved.")).toBeVisible({ timeout: 45000 });

  await page.goto(`${employee}/tax?next=sars`);
  await waitForHydration(page, 'input[name="idNumber"]');
  await fill({ firstNames: "Anna", surname: "João", idNumber: "800101 5009 087", taxNumber: "0001339050", street: "2 Main Road", suburb: "Goodwood", postalCode: "7460" });
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("The tax details are saved.")).toBeVisible({ timeout: 45000 });
  await expect(page.getByRole("row", { name: new RegExp(name) })).toContainText("Complete");

  const file = await page.request.get((await page.getByRole("link", { name: "Test file" }).getAttribute("href"))!);
  expect(file.status()).toBe(200);
  const lines = (await file.text()).trim().split("\r\n");
  expect(lines).toHaveLength(3);
  expect(lines[0]).toContain('2015,"TEST"');
  expect(lines[1]).toContain("3060,8001015009087");
  expect(lines[1]).toContain('3030,"Joao"');
  expect(lines[1]).toContain("4102,2200.00");

  // The id is stored encrypted and never shown whole.
  await page.goto(`${employee}/tax`);
  await expect(page.locator('input[name="idNumber"]')).toHaveAttribute("placeholder", /ends in 087/);
  expect(await page.content()).not.toContain("8001015009087");
});
