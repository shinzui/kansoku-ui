import { defineConfig, devices } from "@playwright/test"

const fakePort = process.env.FAKE_PORT ?? "8090"
const fakeURL = `http://127.0.0.1:${fakePort}`
const appPort = process.env.PORT ?? "3100"

/** Set this to run against a server already running, such as the container. */
const external = process.env.PLAYWRIGHT_BASE_URL
const baseURL = external ?? `http://localhost:${appPort}`

/** A harmless unique marker: finding it in a response means a token leaked. */
export const TOKEN_MARKER = "ksk_s_smoke_7f3a9c1e2b"

export default defineConfig({
  testDir: "e2e/production",
  timeout: 60_000,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { trace: "retain-on-failure", baseURL, ...devices["Desktop Chrome"] },
  webServer: [
    {
      command: `bun run --filter @kansoku-ui/testing fake --port ${fakePort}`,
      cwd: "../..",
      url: `${fakeURL}/health/live`,
      reuseExistingServer: true,
      timeout: 60_000,
    },
    ...(external
      ? []
      : [
          {
            command: "node .output/server/index.mjs",
            url: `${baseURL}/healthz`,
            reuseExistingServer: false,
            timeout: 60_000,
            env: {
              PORT: appPort,
              NODE_ENV: "production",
              KANSOKU_BASE_URL: fakeURL,
              KANSOKU_SERVICE_TOKEN: TOKEN_MARKER,
            },
          },
        ]),
  ],
})
