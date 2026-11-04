import { defineConfig, devices } from "@playwright/test"

const baseURL = "http://localhost:3000"
const fakePort = process.env.FAKE_PORT ?? "8090"
const fakeURL = `http://127.0.0.1:${fakePort}`

// Specs live under e2e/<section>/ and run against the fake kansoku; every project shares its
// in-memory state, so specs that touch cohorts or definitions reset it in beforeEach.
export default defineConfig({
  testDir: "e2e",
  testIgnore: "**/production/**",
  timeout: 30_000,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { trace: "retain-on-failure", baseURL },
  projects: [
    {
      name: "smoke",
      testMatch: /e2e\/smoke\.spec\.ts$/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "fake",
      testDir: "e2e/fake",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: `bun run --filter @kansoku-ui/testing fake --port ${fakePort}`,
      cwd: "../..",
      url: `${fakeURL}/health/live`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "bun run dev",
      url: baseURL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: { KANSOKU_BASE_URL: fakeURL, KANSOKU_SERVICE_TOKEN: "ksk_s_fake" },
    },
  ],
})
