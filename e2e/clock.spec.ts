import { test, expect } from "@playwright/test";
import { randomSuffix } from "./fixtures";

test("the clock in the top bar shows South African time and what is coming", async ({ page }) => {
  const title = "Stock take " + randomSuffix();
  await page.goto("/dashboard/calendar");
  // An hour from now, as the clock on the wall in South Africa shows it.
  const soon = new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 16);
  await page.fill('input[name="title"]', title);
  await page.locator('input[name="startAt"]').fill(soon);
  await page.locator('form:has(input[name="startAt"]) button[type="submit"]').click();
  await expect(page.getByText(title).first()).toBeVisible({ timeout: 45000 });

  await page.goto("/dashboard/hr");
  const clock = page.getByRole("button", { name: /Open the alarm clock/ });
  const time = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Johannesburg" }).slice(0, 2);
  await expect(clock).toContainText(new RegExp(`${time}:\\d\\d`));
  await clock.click();
  await expect(page.getByRole("dialog", { name: "Alarm clock" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Coming days" })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(title) }).first()).toBeVisible();
  await expect(page.getByRole("dialog").getByText(soon.slice(11)).first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Alarm clock" })).toHaveCount(0);

  await page.goto("/dashboard");
  await expect(page.getByText(/Hello/)).toHaveCount(0);
});

test("a reminder rings at its time, comes back when asked, and stops when done", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-29T09:00:00+02:00") });
  await page.goto("/dashboard/hr");
  const clock = page.getByRole("button", { name: /Open the alarm clock/ });
  await clock.click();
  await page.getByLabel("Time", { exact: true }).fill("99");
  await page.getByLabel("What to remember").fill("Call the supplier");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Write the time like 14:30.")).toBeVisible();
  await page.getByLabel("Time", { exact: true }).fill("905");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(clock).toContainText("09:05 Call the supplier");

  const ring = page.getByRole("alert").filter({ hasText: "Call the supplier" });
  await expect(ring).toHaveCount(0);
  await page.clock.runFor(5 * 60_000 + 2_000);
  await expect(ring).toBeVisible();
  await ring.getByRole("button", { name: "Again in 10 min" }).click();
  await expect(ring).toHaveCount(0);
  await page.clock.runFor(10 * 60_000 + 2_000);
  await ring.getByRole("button", { name: "Done" }).click();
  await expect(ring).toHaveCount(0);
  await page.reload();
  await expect(clock).not.toContainText("Call the supplier");
});
