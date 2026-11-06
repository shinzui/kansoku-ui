import type { Page } from "@playwright/test"

import { createDefinition } from "../saved/fixtures"
import { expect, gotoShell, resetFake, test } from "../shell/fixtures"
import { keyEventDefinition } from "./fixtures"

const tabs = (page: Page) => page.getByRole("navigation", { name: "Report tabs" })

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("is a tab of the Reports page, selected at its URL", async ({ page }) => {
  await gotoShell(page, "/reports")
  await tabs(page).getByRole("link", { name: "Marketing" }).click()
  await expect(page).toHaveURL(/\/reports\/marketing$/)
  await expect(tabs(page).getByRole("link", { name: "Marketing" })).toHaveAttribute(
    "aria-current",
    "page",
  )
  await expect(page.getByText("Where visits come from")).toBeVisible()
  await expect(page.getByTestId("report-tile-sessions").getByTestId("stat-value")).toBeVisible()
})

test("the Channels table ranks channels with bounce rate and session length", async ({ page }) => {
  await gotoShell(page, "/reports/marketing")
  const channels = page.getByTestId("breakdown-channels")
  await expect(channels).toContainText("Visits by where their first page came from")
  const headers = channels.getByRole("columnheader")
  await expect(headers).toHaveText([
    "Channel",
    "Visitors",
    "Sessions",
    "Bounce rate",
    "Session length",
  ])
  await expect(channels.getByTestId("ranked-row")).toHaveCount(7)
  await expect(channels.getByTestId("ranked-row").filter({ hasText: "AI assistants" })).toHaveCount(
    1,
  )
  const search = channels.getByTestId("ranked-row").filter({ hasText: "Organic search" })
  await expect(search).toContainText("%")
  await expect(search).toContainText(/\d+[ms]/)
})

test("the Sources table switches its first column with its view", async ({ page }) => {
  await gotoShell(page, "/reports/marketing")
  const sources = page.getByTestId("breakdown-sources")
  await expect(sources.getByRole("columnheader", { name: "Referrer" })).toBeVisible()
  await expect(sources).toContainText("Direct / none")
  await expect(sources).toContainText("news.ycombinator.com")
  await sources.getByRole("radio", { name: "UTM campaign" }).click()
  await expect(sources.getByRole("columnheader", { name: "UTM campaign" })).toBeVisible()
  await expect(sources).toContainText("launch")
  await sources.getByRole("radio", { name: "Landing page" }).click()
  await expect(sources.getByRole("columnheader", { name: "Landing page" })).toBeVisible()
  await expect(sources).toContainText("/pricing")
})

test("switching tabs keeps the period and filters", async ({ page }) => {
  const mobile = encodeURIComponent(
    JSON.stringify([{ dimension: "device_class", value: "mobile" }]),
  )
  await gotoShell(page, `/reports?from=2026-10-01&to=2026-10-11&filter=${mobile}`)
  await tabs(page).getByRole("link", { name: "Marketing" }).click()
  await expect(page).toHaveURL(/\/reports\/marketing\?/)
  await expect(page).toHaveURL(/from=2026-10-01/)
  await expect(page).toHaveURL(/to=2026-10-11/)
  await expect(page.getByTestId("report-filter-chip")).toHaveText("Device: mobile")
  await tabs(page).getByRole("link", { name: "Web" }).click()
  await expect(page).toHaveURL(/\/reports\?.*from=2026-10-01/)
})

test("the headline values are in the server-rendered HTML", async ({ page }) => {
  const html = await (await page.request.get("/reports/marketing")).text()
  expect(html.match(/data-testid="stat-value"/g)).toHaveLength(6)
  expect(html).toContain("Channels")
})

test("without a conversion goal the tables say how to see conversions", async ({ page }) => {
  await gotoShell(page, "/reports/marketing")
  await expect(page.getByTestId("conversions-hint")).toContainText("Mark a conversion goal")
  await expect(
    page.getByTestId("breakdown-channels").getByRole("columnheader", { name: "Converted" }),
  ).toHaveCount(0)
})

test("with a conversion goal the tables show who converted, by source", async ({ page }) => {
  await createDefinition(page, keyEventDefinition("conversion", "user_registered"))
  await gotoShell(page, "/reports/marketing")
  const channels = page.getByTestId("breakdown-channels")
  await expect(channels.getByRole("columnheader", { name: "Converted" })).toBeVisible()
  await expect(channels.getByRole("columnheader", { name: "Conversion rate" })).toBeVisible()
  await expect(page.getByTestId("conversions-hint")).toHaveCount(0)
  const search = channels.getByTestId("ranked-row").filter({ hasText: "Organic search" })
  // Bounce rate and the conversion rate.
  expect((await search.innerText()).match(/%/g)).toHaveLength(2)
  const headers = channels.getByRole("columnheader")
  await expect(headers).toHaveText([
    "Channel",
    "Visitors",
    "Sessions",
    "Bounce rate",
    "Session length",
    "Converted",
    "Conversion rate",
  ])
})
