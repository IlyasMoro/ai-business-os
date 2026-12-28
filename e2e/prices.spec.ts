import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("prices are in rand, and one switch shows them all in dollars", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("From R1,990")).toBeVisible();

  await page.goto("/pricing");
  const main = page.getByRole("main");
  await expect(main.getByText("R1,990").first()).toBeVisible();
  await expect(main).not.toContainText("$");

  await page.getByRole("button", { name: "US dollar" }).click();
  await expect(main.getByText("$229").first()).toBeVisible();
  await expect(main).not.toContainText("R1,990");

  // Remembered on the next visit.
  await page.reload();
  await expect(main.getByText("$229").first()).toBeVisible();
  await page.getByRole("button", { name: "Rand" }).click();
  await expect(main.getByText("R4,990").first()).toBeVisible();
});
