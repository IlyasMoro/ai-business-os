import { test, expect } from "@playwright/test";

test("the assistant slides in from its star, and away again", async ({ page }) => {
  for (const width of [1280, 1600]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/dashboard/hr");
    const star = page.getByRole("button", { name: /^Ask AIBOS/ });
    const panel = page.getByRole("complementary", { name: "AIBOS Assistant" });
    await star.click();
    await expect(star).toHaveAttribute("aria-expanded", "true");
    await expect.poll(async () => Math.round((await panel.boundingBox())!.x)).toBe(width - 400);
    await expect(page.getByRole("textbox", { name: "Ask AIBOS" })).toBeFocused();
    // Open, closed and open again, faster than the movement.
    await page.keyboard.press("Control+j");
    await page.keyboard.press("Control+j");
    await page.waitForTimeout(500);
    await expect(panel).toBeVisible();
    await page.keyboard.press("Control+j");
    await expect(panel).toHaveCount(0);
    await expect(star).toHaveAttribute("aria-expanded", "false");
  }
});

test("on a phone the assistant rises over the page, without the loading line", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/dashboard/hr");
  await page.locator('nav a[href="/dashboard/assistant"]:visible').last().click();
  const panel = page.getByRole("complementary", { name: "AIBOS Assistant" });
  await expect.poll(async () => Math.round((await panel.boundingBox())!.y)).toBe(0);
  await expect(page.getByRole("progressbar", { name: "Opening the page" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/dashboard\/hr$/);
  await page.getByRole("button", { name: "Close the assistant" }).click();
  await expect(panel).toHaveCount(0);
});
