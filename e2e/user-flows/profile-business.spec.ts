import { expect, test } from "@playwright/test";

/**
 * Business profile feature: the list can be filtered to businesses, the new-profile chooser
 * offers a business type, and that type opens the create form.
 */
test.describe("business profile", () => {
  test("profiles list filters by Business", async ({ page }) => {
    await page.goto("/profiles/");
    await page.getByRole("combobox", { name: "Filter by type" }).click();
    await page.getByRole("option", { name: /^Business/ }).click();
    await expect(page.getByRole("combobox", { name: "Filter by type" })).toContainText("Business");
  });

  test("new-profile chooser offers a business type and opens its form", async ({ page }) => {
    await page.goto("/profiles/new/");
    const businessCard = page.locator('a[href*="programType="][href*="BUSINESS" i]').first();
    await expect(businessCard).toBeVisible({ timeout: 45_000 });
    await businessCard.click();
    await expect(page).toHaveURL(/\/profiles\/new\?/);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  });
});
