import { expect, test } from "@playwright/test";

test.use({ storageState: { cookies: [], origins: [] } });

test("Enterprise users can be typed, stepped or picked, within the limits", async ({ page }) => {
  await page.goto("/pricing");
  const users = page.getByRole("textbox", { name: "Users" });
  await page.getByRole("button", { name: "More users" }).click();
  await expect(users).toHaveValue("41");
  await page.getByRole("button", { name: "200 users" }).click();
  await expect(page.getByText("200 users × R135")).toBeVisible();
  await users.fill("120");
  await expect(page.getByText("R16,200").first()).toBeVisible();
  await users.fill("5");
  await users.press("Enter");
  await expect(users).toHaveValue("40");
  await page.getByRole("switch").check();
  await expect(page.getByText("R6,250").first()).toBeVisible();
});
