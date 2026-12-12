import { defineConfig, devices } from "@playwright/test"

const baseURL = "http://localhost:3000"
const fakePort = process.env.FAKE_PORT ?? "8090"
const fakeURL = `http://127.0.0.1:${fakePort}`
// The `people` project runs a second app with the optional Meibo directory on (ADR-17), against
// its own fake kansoku whose first users go by the fake directory's Shōmei subjects.
const peopleURL = "http://localhost:3200"
const namedFakePort = process.env.NAMED_FAKE_PORT ?? "8092"
const namedFakeURL = `http://127.0.0.1:${namedFakePort}`
const meiboPort = process.env.FAKE_MEIBO_PORT ?? "8091"
const meiboURL = `http://127.0.0.1:${meiboPort}`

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
    {
      name: "people",
      testDir: "e2e/people",
      use: { ...devices["Desktop Chrome"], baseURL: peopleURL },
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
    {
      command: `bun run --filter @kansoku-ui/testing fake --port ${namedFakePort} --meibo-subjects`,
      cwd: "../..",
      url: `${namedFakeURL}/health/live`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: `bun run --filter @kansoku-ui/testing fake-meibo --port ${meiboPort}`,
      cwd: "../..",
      url: `${meiboURL}/health/live`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "bunx vite dev --port 3200 --strictPort",
      url: peopleURL,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
      env: {
        VITE_HIDE_DEVTOOLS: "1",
        KANSOKU_CONNECTIONS: JSON.stringify([
          { id: "default", name: "Default", baseUrl: namedFakeURL, token: "ksk_s_fake" },
        ]),
        KANSOKU_UI_MEIBO_URL: meiboURL,
        KANSOKU_UI_MEIBO_TOKEN_URL: `${meiboURL}/oauth/token`,
        KANSOKU_UI_MEIBO_CLIENT_ID: "meibo-reader",
        KANSOKU_UI_MEIBO_CLIENT_SECRET: "meibo-reader-secret",
        KANSOKU_UI_MEIBO_ORGANIZATION: "tan",
      },
    },
  ],
})
