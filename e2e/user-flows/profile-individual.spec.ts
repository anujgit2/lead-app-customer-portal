import { expect, test } from "@playwright/test";

/**
 * Individual profile feature: the list can be filtered to individuals, the new-profile chooser
 * offers an individual type, and that type opens the create form.
 */
test.describe("individual profile", () => {
  test("profiles list filters by Individual", async ({ page }) => {
    await page.goto("/profiles/");
    await page.getByRole("combobox", { name: "Filter by type" }).click();
    await page.getByRole("option", { name: /^Individual/ }).click();
    await expect(page.getByRole("combobox", { name: "Filter by type" })).toContainText("Individual");
  });

  test("new-profile chooser offers an individual type and opens its form", async ({ page }) => {
    await page.goto("/profiles/new/");
    const individualCard = page.locator('a[href*="programType="]:not([href*="BUSINESS" i])').first();
    await expect(individualCard).toBeVisible({ timeout: 45_000 });
    await individualCard.click();
    await expect(page).toHaveURL(/\/profiles\/new\?/);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  });
});
