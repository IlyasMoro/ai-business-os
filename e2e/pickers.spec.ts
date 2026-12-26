import { test, expect } from "@playwright/test";
import { waitForHydration } from "./fixtures";

test("dates and suggestions open the system's own panels", async ({ page }) => {
  await page.goto("/dashboard/accounting/new");
  await waitForHydration(page, 'input[name="category"]');
  await page.fill('input[name="date"]', "2027-02-10");
  await page.getByRole("button", { name: "Open calendar" }).click();
  const calendar = page.getByRole("dialog", { name: "Choose a date" });
  await expect(calendar).toContainText("February 2027");
  await calendar.getByRole("button", { name: "Next month" }).click();
  await calendar.getByRole("button", { name: "15 March 2027" }).click();
  await expect(calendar).toBeHidden();
  await expect(page.locator('input[name="date"]')).toHaveValue("2027-03-15");

  // Nothing in the app may fall back to the browser's own lists.
  await expect(page.locator("datalist")).toHaveCount(0);
  const [panel, list] = await page.evaluate(() => [
    getComputedStyle(document.querySelector(".pop-panel")!).backgroundColor,
    getComputedStyle(document.querySelector("select")!).backgroundColor,
  ]);
  expect(panel).toBe(list);
});
