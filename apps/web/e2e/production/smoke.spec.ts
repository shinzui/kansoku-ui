import { readFileSync } from "node:fs"

import { expect, test } from "@playwright/test"

const TOKEN_MARKER = "ksk_s_smoke_7f3a9c1e2b"
const version = (
  JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
    version: string
  }
).version

test("the probe answers without HTML", async ({ request }) => {
  const response = await request.get("/healthz")
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ status: "ok" })
})

test("every stylesheet a page links is published", async ({ page, request }) => {
  await page.goto("/")
  const links = await page
    .locator('link[rel="stylesheet"]')
    .evaluateAll((found) => found.map((link) => (link as HTMLLinkElement).href))
  expect(links.length).toBeGreaterThan(0)
  for (const link of links) expect((await request.get(link)).status(), link).toBe(200)
})

test("development routes are absent", async ({ request }) => {
  expect((await request.get("/dev/charts")).status()).toBe(404)
  expect((await request.get("/dev/api")).status()).toBe(404)
})

test("the complete application works and no token crosses to the browser", async ({ page }) => {
  const seen: string[] = []
  const pending: Promise<unknown>[] = []
  page.on("request", (sent) => {
    seen.push(sent.url(), JSON.stringify(sent.headers()), sent.postData() ?? "")
  })
  page.on("response", (received) => {
    seen.push(JSON.stringify(received.headers()))
    pending.push(
      received
        .text()
        .then((body) => seen.push(body))
        .catch(() => undefined),
    )
  })

  const walk = async (path: string) => {
    await page.goto(path)
    await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  }

  await walk("/")
  await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible()
  await expect(page.getByTestId("version")).toContainText(`v${version} · `)
  await expect(page.getByTestId("version")).not.toContainText("unknown")
  await expect(page.getByTestId("health-dot")).toHaveAttribute("data-health", "healthy")
  await expect(page.getByTestId("tile-events").getByTestId("stat-value")).toBeVisible()

  await walk("/explore")
  await expect(page.getByTestId("query-panel")).toBeVisible()
  await page
    .getByTestId("query-panel")
    .getByRole("button", { name: / Metric$/ })
    .click()
  await page.getByRole("option", { name: "Events", exact: true }).click()
  await page.getByRole("radio", { name: "Last 7 days" }).click()
  await expect(page.getByTestId("result-summary")).toContainText("points")
  await expect(page.getByTestId("result-panel").locator("svg.ts-chart").first()).toBeVisible()

  for (const [kind, builder] of [
    ["Funnel", "funnel-builder"],
    ["Retention", "retention-builder"],
    ["Paths", "paths-builder"],
    ["Experiment", "experiment-builder"],
  ] as const) {
    await page.getByRole("button", { name: "New tab" }).click()
    await page.getByRole("menuitem", { name: kind }).click()
    await expect(page.getByTestId(builder)).toBeVisible()
  }

  for (const [path, heading] of [
    ["/cohorts", "Cohorts"],
    ["/saved-metrics", "Saved metrics"],
    ["/events", "Events"],
    ["/settings", "Settings"],
  ] as const) {
    await walk(path)
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible()
  }

  await Promise.all(pending)
  expect(seen.length).toBeGreaterThan(50)
  for (const entry of seen) expect(entry).not.toContain(TOKEN_MARKER)
  expect(seen.join("\n")).not.toContain("ksk_s_")
})
