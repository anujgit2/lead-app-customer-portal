import { defineConfig, devices } from "@playwright/test";

/**
 * Feature tests that run as a real customer, against a running portal and its backend.
 * Credentials come from the environment, never from files:
 *
 *   PLAYWRIGHT_BASE_URL=http://myprofile.loantris-dev-linux.com \
 *   TEST_USER_EMAIL=... TEST_USER_PASSWORD=... \
 *   npm run e2e:user
 *
 * Use `npm run e2e:user -- --project=signin` to run one feature area.
 */
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://myprofile.loantris-dev-linux.com";

export default defineConfig({
  testDir: "./e2e/user-flows",
  testMatch: "**/*.spec.ts",
  outputDir: "./e2e/results-user/artifacts",
  fullyParallel: false,
  workers: 1,
  timeout: 120_000,
  expect: { timeout: 20_000 },
  retries: 0,
  reporter: [
    ["list"],
    ["html", { outputFolder: "./e2e/results-user/html", open: "never" }],
  ],
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
  },
  projects: [
    {
      name: "setup",
      testMatch: "auth.setup.ts",
    },
    {
      name: "signin",
      testMatch: "signin.spec.ts",
      dependencies: ["setup"],
      use: { storageState: "e2e/.auth/user.json" },
    },
    {
      name: "loan-application",
      testMatch: "loan-application.spec.ts",
      dependencies: ["setup"],
      use: { storageState: "e2e/.auth/user.json" },
    },
    {
      name: "profile-individual",
      testMatch: "profile-individual.spec.ts",
      dependencies: ["setup"],
      use: { storageState: "e2e/.auth/user.json" },
    },
    {
      name: "profile-business",
      testMatch: "profile-business.spec.ts",
      dependencies: ["setup"],
      use: { storageState: "e2e/.auth/user.json" },
    },
  ],
});
