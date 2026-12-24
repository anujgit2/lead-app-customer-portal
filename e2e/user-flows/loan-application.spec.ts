import { expect, test } from "@playwright/test";

/**
 * Loan application feature: entry points (the start page opens the profile chooser or the wizard,
 * and the applications list loads), plus a business loan applied for end to end as the test customer.
 */
test.describe("business loan application, end to end", () => {
  test("customer applies for a business loan and submits the request", async ({ page }) => {
    // Business Loan from Apply for loan lists ongoing applications. Start a new one from there.
    await page.goto("/apply-for-loan/");
    await page.getByRole("link", { name: /Business Loan/ }).first().click();
    const startNew = page.getByRole("dialog").getByRole("button", { name: "Start a new application" });
    if (await startNew.waitFor({ state: "visible", timeout: 10_000 }).then(() => true, () => false)) {
      await startNew.click();
    } else {
      await page.getByRole("button", { name: "Get started", exact: true })
        .or(page.getByRole("link", { name: "Get started", exact: true }))
        .first()
        .click();
    }


    await expect(page).toHaveURL(/\/apply-for-loan\/business\/form\/?\?id=/, { timeout: 45_000 });
    await expect(page.getByRole("heading", { name: "First, tell us about your business." })).toBeVisible();

    // Step 1: business profile (pre-filled from the customer's profile).
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    // Step 2: loan details.
    await expect(page.getByRole("heading", { name: "What would you like to make possible?" })).toBeVisible();
    await page.getByRole("button", { name: "Working Capital", exact: true }).click().catch(() => {});
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    // Step 3: documents are optional at this stage.
    await expect(page.getByRole("heading", { name: "A few documents, when you're ready." })).toBeVisible();
    await page.getByRole("button", { name: "Continue", exact: true }).click();

    // Step 4: review and submit.
    await expect(page.getByRole("heading", { name: "Everything look right?" })).toBeVisible();
    await page.getByRole("checkbox").first().check();
    await page.getByRole("button", { name: "Submit request", exact: true }).click();

    await expect(page).not.toHaveURL(/\/apply-for-loan\/business\/form\//, { timeout: 45_000 });
  });
});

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
