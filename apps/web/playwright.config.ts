import { defineConfig, devices } from "@playwright/test"

const baseURL = "http://localhost:3000"
const fakePort = process.env.FAKE_PORT ?? "8090"
const fakeURL = `http://127.0.0.1:${fakePort}`

// Specs live under e2e/<section>/ and run against the fake kansoku; every project shares its
// in-memory state, so specs that touch cohorts or definitions reset it in beforeEach.
export default defineConfig({
  testDir: "e2e",
  testIgnore: ["**/production/**", "**/real/**"],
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
    {
      name: "shell",
      testDir: "e2e/shell",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "explore",
      testDir: "e2e/explore",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "analyses",
      testDir: "e2e/analyses",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "saved",
      testDir: "e2e/saved",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "overview",
      testDir: "e2e/overview",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "reports",
      testDir: "e2e/reports",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "users",
      testDir: "e2e/users",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "catalog",
      testDir: "e2e/catalog",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "insights",
      testDir: "e2e/insights",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "charts",
      testDir: "e2e/charts",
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
      // The second connection is a closed port: it is how the footer's red state is tested.
      env: {
        // The devtools toggle floats over the page and intercepts clicks.
        VITE_HIDE_DEVTOOLS: "1",
        KANSOKU_CONNECTIONS: JSON.stringify([
          { id: "default", name: "Default", baseUrl: fakeURL, token: "ksk_s_fake" },
          { id: "down", name: "Down", baseUrl: "http://127.0.0.1:1", token: "ksk_s_fake" },
        ]),
      },
    },
  ],
})
