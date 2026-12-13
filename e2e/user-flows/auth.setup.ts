import fs from "node:fs";
import path from "node:path";
import { expect, test as setup } from "@playwright/test";

/**
 * Signs in once with the test customer and saves the session, so feature specs start signed in.
 * Reads TEST_USER_EMAIL and TEST_USER_PASSWORD from the environment. Nothing is stored in the repo.
 */
export const AUTH_FILE = path.resolve(__dirname, "..", ".auth", "user.json");

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Export it before running the user flows.`);
  return value;
}

setup("sign in as the test customer", async ({ page }) => {
  const email = requiredEnv("TEST_USER_EMAIL");
  const password = requiredEnv("TEST_USER_PASSWORD");

  await page.goto("/auth/login/");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();

  await page.locator("#identifier").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(page).toHaveURL(/\/dashboard\/?$/, { timeout: 45_000 });

  fs.mkdirSync(path.dirname(AUTH_FILE), { recursive: true });
  await page.context().storageState({ path: AUTH_FILE });
});
