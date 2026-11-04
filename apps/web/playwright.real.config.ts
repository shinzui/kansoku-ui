import { defineConfig, devices } from "@playwright/test"

/**
 * Walks the UI against a server already running with a real kansoku's connection. It starts
 * nothing: see "Phase 3 release gate" in docs/plans/9-build-the-overview-page-and-event-catalog.md.
 */
export default defineConfig({
  testDir: "e2e/real",
  timeout: 180_000,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3100",
    trace: "retain-on-failure",
    ...devices["Desktop Chrome"],
  },
})
