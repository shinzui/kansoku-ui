import type { Page } from "@playwright/test"

import { expect, gotoShell, resetFake, test } from "../shell/fixtures"

const VITALS = ["lcp", "inp", "cls", "fcp", "ttfb"] as const
const tile = (page: Page, id: string) => page.getByTestId(`report-tile-vital-${id}`)
const panel = (page: Page) => page.getByTestId("breakdown-slowest-pages")
const filter = (dimension: string, value: string) =>
  encodeURIComponent(JSON.stringify([{ dimension, value }]))

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("five vital tiles with a formatted p75, a rating, samples and a change", async ({ page }) => {
  await gotoShell(page, "/reports/health")
  for (const id of VITALS) {
    await expect(tile(page, id).getByTestId("stat-value")).toBeVisible()
    await expect(tile(page, id)).toContainText(/Good|Needs improvement|Poor/)
    await expect(tile(page, id)).toContainText(/[\d,.]+K? samples/)
    await expect(tile(page, id)).toContainText("vs previous period")
  }
  await expect(tile(page, "lcp").getByTestId("stat-value")).toHaveText(/^(\d+ms|\d+\.\d\ds)$/)
  await expect(tile(page, "cls").getByTestId("stat-value")).toHaveText(/^0\.\d\d$/)
})

test("the vitals are in the server-rendered HTML", async ({ page }) => {
  const html = await (await page.request.get("/reports/health")).text()
  expect(html).toContain('data-testid="report-tile-vital-lcp"')
  expect(html).toMatch(/report-tile-vital-cls[\s\S]*?data-testid="stat-value"[^>]*>0\.\d\d</)
})

test("the LCP tile opens a percentile of value over web_vital", async ({ page }) => {
  await gotoShell(page, "/reports/health")
  await tile(page, "lcp").getByRole("button", { name: "Open LCP in explorer" }).click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/aggregation=percentile/)
  await expect(page).toHaveURL(/quantile=0\.75/)
  await expect(page).toHaveURL(/web_vital/)
  await expect(page.getByTestId("result-panel").getByRole("heading", { level: 2 })).toHaveText(
    "Custom · p75 of value",
  )
})

test("device and source filters keep the vitals", async ({ page }) => {
  await gotoShell(page, `/reports/health?filter=${filter("device_class", "mobile")}`)
  await expect(tile(page, "lcp").getByTestId("stat-value")).toBeVisible()
  await gotoShell(page, `/reports/health?filter=${filter("channel", "organic_search")}`)
  await expect(tile(page, "lcp").getByTestId("stat-value")).toBeVisible()
  await expect(page.getByTestId("report-tile-blocked")).toHaveCount(0)
  await tile(page, "lcp").getByRole("button", { name: "Open LCP in explorer" }).click()
  await expect(page).toHaveURL(/session%3Achannel|session:channel/)
})

test("a period without samples says how to turn on vital capture", async ({ page }) => {
  await gotoShell(page, "/reports/health?from=2025-06-01&to=2025-07-01")
  await expect(page.getByTestId("health-no-vitals")).toContainText("webVitals: true")
  await expect(tile(page, "lcp")).toHaveCount(0)
})

const SECONDS = (text: string) => Number.parseFloat(text) / (text.trim().endsWith("ms") ? 1000 : 1)

test("the slowest pages: slowest first, three vitals, rare pages left out, rows link", async ({
  page,
}) => {
  await gotoShell(page, "/reports/health")
  await expect(panel(page).getByRole("columnheader")).toHaveText(["Page", "LCP p75", "Samples"])
  const rows = await panel(page).getByTestId("ranked-row").all()
  const values = await Promise.all(rows.map((row) => row.getByRole("gridcell").first().innerText()))
  const seconds = values.map(SECONDS)
  expect(seconds.length).toBeGreaterThan(2)
  expect(seconds).toEqual(seconds.toSorted((left, right) => right - left))
  await expect(panel(page)).not.toContainText("/careers")
  await expect(panel(page)).not.toContainText("/contact")

  await panel(page).getByRole("radio", { name: "INP" }).click()
  await expect(panel(page).getByRole("columnheader")).toHaveText(["Page", "INP p75", "Samples"])
  await panel(page).getByRole("radio", { name: "CLS" }).click()
  await expect(panel(page).getByRole("columnheader")).toHaveText(["Page", "CLS p75", "Samples"])
  await expect(panel(page).getByTestId("ranked-row").first()).toContainText(/0\.\d\d/)

  await panel(page).getByTestId("ranked-row").first().click()
  await expect(page).toHaveURL(
    /\/reports\/segment\?.*dimension=route.*tab=health|tab=health.*dimension=route/,
  )
})
