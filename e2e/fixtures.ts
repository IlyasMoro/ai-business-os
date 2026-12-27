import { expect, type Page } from "@playwright/test";

export function randomSuffix(): string {
  return Math.random().toString(36).slice(2, 10);
}

export async function registerCompany(
  page: Page,
  opts?: { email?: string; companyName?: string; password?: string }
): Promise<{ email: string; companyName: string; password: string }> {
  const suffix = randomSuffix();
  const email = opts?.email ?? `e2e+${suffix}@example.com`;
  const companyName = opts?.companyName ?? `E2E Co ${suffix}`;
  const password = opts?.password ?? "river-Lamp-49-carpet";

  await page.goto("/register");
  await page.fill('input[name="companyName"]', companyName);
  await page.fill('input[name="name"]', "E2E Tester");
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.locator('form:has(input[name="companyName"]) button[type="submit"]').click();
  await page.waitForURL("**/dashboard**", { timeout: 30000 });

  return { email, companyName, password };
}

export async function loginAs(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.fill('input[name="email"]', email);
  // Two steps: the email, then the password.
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.fill('input[name="password"]', password);
  await page.locator('form:has(input[name="password"]) button[type="submit"]').click();
  await page.waitForURL("**/dashboard**", { timeout: 30000 });
}

export async function createCustomer(page: Page, name: string): Promise<void> {
  await page.goto("/dashboard/crm/new");
  await page.fill('input[name="name"]', name);
  await page.fill('input[name="email"]', `contact+${randomSuffix()}@example.com`);
  await page.getByRole("button", { name: "Create customer" }).click();
  await page.waitForURL(/\/dashboard\/crm\/(?!new$)[^/]+$/, { timeout: 45000 });
}

/**
 * Changes an auto submitting <select> and waits for its server action to
 * finish. Waits for React to hydrate the select first: changing it before
 * then fires no onChange, so nothing is saved.
 */
export async function selectAndSave(page: Page, selector: string, value: string): Promise<void> {
  await page.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      return !!el && Object.keys(el).some((k) => k.startsWith("__reactProps"));
    },
    selector
  );
  const saved = page.waitForResponse((r) => r.request().method() === "POST" && !!r.request().headers()["next-action"]);
  await page.selectOption(selector, value);
  await saved;
  await page.waitForFunction((sel) => !(document.querySelector(sel) as HTMLSelectElement | null)?.disabled, selector);
}

/** Waits until React has hydrated the element, so typing and submitting reach its handlers. */
export async function waitForHydration(page: Page, selector: string): Promise<void> {
  await page.waitForFunction(
    (sel) => {
      const el = document.querySelector(sel);
      return !!el && Object.keys(el).some((k) => k.startsWith("__reactProps"));
    },
    selector,
    { timeout: 45000 }
  );
}

/** Opens a section of the menu, so its pages show beside it. */
export async function openSection(page: Page, key: string): Promise<void> {
  const tile = page.locator(`aside [data-tile="${key}"]`);
  // On a slow machine the mouse can arrive before React listens, and a
  // mouse that is already there sends nothing new: leave and come again.
  await expect(async () => {
    await page.mouse.move(900, 400);
    await tile.hover();
    await expect(tile).toHaveAttribute("aria-expanded", "true", { timeout: 2000 });
  }).toPass({ timeout: 40000 });
}
