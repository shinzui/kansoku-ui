import type { Page } from "@playwright/test"

import { expect, gotoShell, resetFake, test } from "../shell/fixtures"

const tabs = (page: Page) => page.getByRole("navigation", { name: "Report tabs" })

const MOBILE = encodeURIComponent(JSON.stringify([{ dimension: "device_class", value: "mobile" }]))

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("is the third tab of the Reports page and keeps the period and filters", async ({ page }) => {
  await gotoShell(page, `/reports?from=2026-10-01&to=2026-10-11&filter=${MOBILE}`)
  await expect(tabs(page).getByRole("link")).toHaveText(["Web", "Marketing", "Health"])
  await tabs(page).getByRole("link", { name: "Health" }).click()
  await expect(page).toHaveURL(/\/reports\/health\?/)
  await expect(page).toHaveURL(/from=2026-10-01/)
  await expect(page).toHaveURL(/to=2026-10-11/)
  await expect(page).toHaveURL(/device_class/)
  await expect(tabs(page).getByRole("link", { name: "Health" })).toHaveAttribute(
    "aria-current",
    "page",
  )
  await expect(page.getByText("Whether the site is broken")).toBeVisible()
  await expect(page.getByTestId("health-tab")).toBeAttached()
})

test("a segment page opened from the Health tab returns to it", async ({ page }) => {
  await gotoShell(
    page,
    "/reports/segment?dimension=route&value=%2Fpricing&tab=health&from=2026-10-01&to=2026-10-11",
  )
  await page.getByRole("link", { name: "Back to Health" }).click()
  await expect(page).toHaveURL(/\/reports\/health\?from=2026-10-01&to=2026-10-11$/)
})

const TILES = [
  ["errors", "Errors"],
  ["people-affected", "People affected"],
  ["sessions-with-error", "Sessions with an error"],
  ["errors-per-person", "Errors per person"],
] as const

const tile = (page: Page, id: string) => page.getByTestId(`report-tile-${id}`)
const CHANNEL = encodeURIComponent(
  JSON.stringify([{ dimension: "channel", value: "organic_search" }]),
)

test("the error report: tiles with a change, bars over time, pages and top errors", async ({
  page,
}) => {
  await gotoShell(page, "/reports/health")
  for (const [id, title] of TILES) {
    await expect(tile(page, id)).toContainText(title)
    await expect(tile(page, id).getByTestId("stat-value")).toHaveText(/\d/)
    await expect(tile(page, id)).toContainText("vs previous period")
  }
  await expect(tile(page, "sessions-with-error").getByTestId("stat-value")).toHaveText(/%$/)
  await expect(tile(page, "sessions-with-error")).toContainText(/[\d,.K]+ of [\d,.K]+ sessions/)

  const chart = page.getByTestId("health-errors-chart")
  await expect(chart).toContainText("Errors over time")
  await expect(page.getByTestId("health-errors-subtitle")).toContainText(
    /errors in this period · [\d,]+ the period before/,
  )
  await expect(chart.locator("svg.ts-chart").first()).toBeVisible()

  const pages = page.getByTestId("breakdown-error-pages")
  await expect(pages.getByRole("columnheader")).toHaveText(["Page", "Errors", "People"])
  await expect(pages.getByTestId("ranked-row").first()).toBeVisible()

  const top = page.getByTestId("breakdown-top-errors")
  await expect(top.getByRole("columnheader")).toHaveText(["Message", "Errors", "People"])
  await expect(top).toContainText("Failed to fetch")
  await expect(top.getByTestId("ranked-row").first().getByRole("link")).toHaveCount(0)
  await top.getByRole("radio", { name: "Type" }).click()
  await expect(top.getByRole("columnheader")).toHaveText(["Type", "Errors", "People"])
  await expect(top).toContainText("TypeError")

  await pages.getByTestId("ranked-row").filter({ hasText: "/pricing" }).click()
  await expect(page).toHaveURL(/\/reports\/segment\?.*tab=health/)
  await expect(page.getByRole("link", { name: "Back to Health" })).toBeVisible()
})

test("every error number honours a device and a source filter", async ({ page }) => {
  await gotoShell(page, "/reports/health")
  const before = await tile(page, "errors").getByTestId("stat-value").textContent()
  await gotoShell(page, `/reports/health?filter=${MOBILE}`)
  for (const [id] of TILES) {
    await expect(tile(page, id).getByTestId("stat-value")).toHaveText(/\d/)
  }
  await expect(page.getByTestId("report-tile-blocked")).toHaveCount(0)
  expect(await tile(page, "errors").getByTestId("stat-value").textContent()).not.toBe(before)

  await gotoShell(page, `/reports/health?filter=${CHANNEL}`)
  await expect(page.getByTestId("report-tile-blocked")).toHaveCount(0)
  await tile(page, "errors").getByRole("button", { name: "Open Errors in explorer" }).click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/session%3Achannel|session:channel/)
  await expect(page).toHaveURL(/client_error/)
})

test("sessions with an error need a session filter and open as their own selection", async ({
  page,
}) => {
  const ROUTE = encodeURIComponent(JSON.stringify([{ dimension: "route", value: "/pricing" }]))
  await gotoShell(page, `/reports/health?filter=${ROUTE}`)
  await expect(page.getByTestId("report-tile-blocked")).toHaveCount(1)
  await expect(page.getByTestId("report-tile-blocked")).toContainText("Sessions with an error")
  await expect(tile(page, "errors").getByTestId("stat-value")).toHaveText(/\d/)

  await gotoShell(page, "/reports/health")
  await tile(page, "sessions-with-error")
    .getByRole("button", { name: "Open Sessions with an error in explorer" })
    .click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/containsEvent/)
  await expect(page.getByText("containing client_error").first()).toBeVisible()
})

test("the headline numbers are in the server-rendered HTML", async ({ page }) => {
  const html = await (await page.request.get("/reports/health")).text()
  for (const [, title] of TILES) expect(html).toContain(title)
  expect(html.match(/data-testid="stat-value"/g)?.length ?? 0).toBeGreaterThanOrEqual(4)
})

test("a period before capture began says how to turn it on", async ({ page }) => {
  await gotoShell(page, "/reports/health?from=2025-06-01&to=2025-07-01")
  await expect(page.getByTestId("health-no-errors")).toContainText("No errors reported")
  await expect(page.getByTestId("health-no-errors")).toContainText("clientErrors: true")
  await expect(page.getByTestId("health-errors-chart")).toHaveCount(0)
  await gotoShell(page, `/reports/health?from=2025-06-01&to=2025-07-01&filter=${MOBILE}`)
  await expect(page.getByTestId("health-no-errors")).toContainText("with these filters")
})
