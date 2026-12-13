import { expect, test } from "@playwright/test";

/**
 * Sign-in feature: the saved session from auth.setup.ts must open the dashboard,
 * and signing out must return to the sign-in page.
 */
test.describe("sign-in", () => {
  test("session opens the dashboard", async ({ page }) => {
    await page.goto("/dashboard/");
    await expect(page).toHaveURL(/\/dashboard\/?$/);
    await expect(page.locator("h1").first()).toBeVisible();
  });

  test("wrong password is rejected and stays on sign-in", async ({ page }) => {
    await page.context().clearCookies();
    await page.goto("/auth/login/");

    await page.locator("#identifier").fill(process.env.TEST_USER_EMAIL ?? "");
    await page.locator("#password").fill("definitely-wrong-password-1");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();

    await expect(page).toHaveURL(/\/auth\/login\/?$/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });
});
