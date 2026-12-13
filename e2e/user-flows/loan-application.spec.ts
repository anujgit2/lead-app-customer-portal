import { expect, test } from "@playwright/test";

/**
 * Loan application feature, entry points only: the start page opens the profile chooser or the
 * wizard, and the applications list loads. Filling every step is covered in a later pass, once
 * these entry checks pass against the dev backend.
 */
test.describe("loan application", () => {
  test("applications list loads for the signed-in customer", async ({ page }) => {
    await page.goto("/applications/");
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  });

  test("starting a new application opens the chooser or the wizard", async ({ page }) => {
    await page.goto("/loan-application/new/");

    const chooser = page.getByRole("dialog");
    const continueButton = page.getByRole("button", { name: "Continue", exact: true });

    await expect(chooser.or(continueButton).first()).toBeVisible({ timeout: 45_000 });
  });
});
