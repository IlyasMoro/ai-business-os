import { test, expect } from "@playwright/test";
import { randomSuffix } from "./fixtures";

test("the clock in the top bar shows South African time and the coming week", async ({ page }) => {
  const title = "Stock take " + randomSuffix();
  await page.goto("/dashboard/calendar");
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Johannesburg" }).format(new Date(Date.now() + 86_400_000));
  await page.fill('input[name="title"]', title);
  await page.locator('input[name="startAt"]').fill(`${day}T10:00`);
  await page.locator('form:has(input[name="startAt"]) button[type="submit"]').click();
  await expect(page.getByText(title).first()).toBeVisible({ timeout: 45000 });

  await page.goto("/dashboard/hr");
  const clock = page.getByRole("button", { name: /Show the coming week/ });
  const time = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Johannesburg" }).slice(0, 2);
  await expect(clock).toContainText(new RegExp(`^${time}:\\d\\d`));
  await clock.click();
  await expect(page.getByRole("heading", { name: "Tomorrow" })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Tomorrow" })).toHaveCount(0);

  await page.goto("/dashboard");
  await expect(page.getByText(/Hello/)).toHaveCount(0);
});
