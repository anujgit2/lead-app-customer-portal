import { expect, test, type Page } from "@playwright/test";

/**
 * Business loan apply flow (/apply-for-loan/business): overview → Get started →
 * business profile → funding → documents → review. Stops at review; it does not submit.
 *
 *   E2E_CUSTOMER_EMAIL=... E2E_CUSTOMER_PASSWORD=... \
 *     npx playwright test e2e/apply-for-loan-business.spec.ts
 */

// Resolve the portal host through the local nginx proxy when no base URL is given.
const hostRule = process.env.PLAYWRIGHT_BASE_URL
  ? []
  : ["--host-resolver-rules=MAP customer.loantris.local 127.0.0.1:80"];
test.use({
  baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://customer.loantris.local",
  launchOptions: { args: hostRule },
});

test.setTimeout(180_000);

const field = (sectionCode: string, key: string) => `f-lead_details-${sectionCode}-${key}`;

test("business loan: overview, profile, funding, documents and review", async ({ page }) => {
  const email = process.env.E2E_CUSTOMER_EMAIL;
  const password = process.env.E2E_CUSTOMER_PASSWORD;
  test.skip(!email || !password, "Set E2E_CUSTOMER_EMAIL and E2E_CUSTOMER_PASSWORD.");

  await signIn(page, email!, password!);

  // Overview
  // Business Loan from Apply for loan lists ongoing applications. Start a new one from there.
  await page.goto("/apply-for-loan/");
  await page.getByRole("link", { name: /Business Loan/ }).first().click();
  const startNew = page.getByRole("dialog").getByRole("button", { name: "Start a new application" });
  if (await startNew.waitFor({ state: "visible", timeout: 10_000 }).then(() => true, () => false)) {
    await startNew.click();
  } else {
    await expect(page.getByText("Let's move your business forward.")).toBeVisible();
    await page.getByRole("button", { name: "Get started" }).click();
  }
  await expect(page).toHaveURL(/\/apply-for-loan\/business\/form\/\?id=/);

  // The start endpoint continues the customer's open lead, and submitted leads still count as open.
  // If this account already submitted its business loan, the form shows a submitted notice instead.
  const submitted = await page
    .getByText("Your application is submitted")
    .isVisible({ timeout: 15_000 })
    .catch(() => false);
  expect(submitted, "This account already has a submitted business loan lead, so the form is read-only. Use an account without one.").toBe(false);

  // Screen 1: business profile
  await expect(page.getByText("First, tell us about your business.")).toBeVisible();
  await page.locator(`#${field("lead_company", "companyName")}`).fill("Acme Traders QA");
  await page.locator(`#${field("lead_company", "companyType")}`).selectOption("PROPRIETORSHIP");
  await page.locator(`#${field("lead_company", "contactEmail")}`).fill("contact.company.001@yopmail.com");
  await page.locator(`#${field("lead_company", "lead_mobile")}`).fill("9876543210");
  await page.locator(`#${field("lead_company", "lastYearRevenue")}`).fill("1500000");
  await page.getByRole("radio", { name: "Yes" }).click();
  await page.locator(`#${field("lead_company", "totalDebtObligation")}`).fill("245000");
  await page.getByRole("button", { name: "Continue" }).click();

  // Screen 2: funding
  await expect(page.getByText("What would you like to make possible?")).toBeVisible();
  await page.getByRole("button", { name: "Business Expansion" }).click();
  await page.getByRole("button", { name: "Working Capital" }).click();
  await page.locator(`#${field("loan_request", "requestedLoanAmount")}`).fill("1500000");
  await page.getByRole("button", { name: "Continue" }).click();

  // Screen 3: documents
  await expect(page.getByText("A few documents, when you're ready.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Upload document" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Select from documents" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // Screen 4: review
  await expect(page.getByText("Everything look right?")).toBeVisible();
  await expect(page.getByText("Document checklist")).toBeVisible();
  await expect(page.getByText("Acme Traders QA")).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit request" })).toBeVisible();
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/auth/login/");
  await page.locator("#identifier").fill(email);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).not.toHaveURL(/\/auth\/login/);
}
