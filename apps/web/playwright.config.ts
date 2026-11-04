import { defineConfig, devices } from "@playwright/test"

const baseURL = "http://localhost:3000"

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { trace: "retain-on-failure", baseURL },
  projects: [
    {
      name: "smoke",
      testMatch: "smoke.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "bun run dev",
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { KANSOKU_BASE_URL: "http://127.0.0.1:8090", KANSOKU_SERVICE_TOKEN: "ksk_s_fake" },
    },
    // The fake kansoku joins here with docs/plans/3-provide-a-fake-kansoku-server-and-recorded-fixtures-for-development-and-tests.md.
  ],
})
