import type { Page } from "@playwright/test"

import { createDefinition } from "../saved/fixtures"
import { expect, gotoShell, resetFake, test } from "../shell/fixtures"
import { keyEventDefinition } from "./fixtures"

const tile = (page: Page, id: string) => page.getByTestId(`report-tile-${id}`)
const row = (page: Page, panel: string, text: string) =>
  page.getByTestId(`breakdown-${panel}`).getByTestId("ranked-row").filter({ hasText: text })

async function expectValue(page: Page, id: string) {
  await expect(tile(page, id).getByTestId("stat-value")).toBeVisible()
}

async function expectBlocked(page: Page, id: string) {
  await expect(tile(page, id).getByTestId("report-tile-blocked")).toBeVisible()
}

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("a channel row opens its segment page, and Filter all reports applies it", async ({
  page,
}) => {
  await gotoShell(page, "/reports/marketing")
  await row(page, "channels", "Organic search").click()
  await expect(page).toHaveURL(/\/reports\/segment\?/)
  const url = new URL(page.url())
  expect(url.searchParams.get("dimension")).toBe("channel")
  expect(url.searchParams.get("value")).toBe("organic_search")
  expect(url.searchParams.get("tab")).toBe("marketing")

  await expect(page.getByRole("heading", { name: "Organic search", level: 2 })).toBeVisible()
  await expect(page.getByTestId("segment-subtitle")).toHaveText(
    "Channel · visits whose first page came from here",
  )
  await expectValue(page, "sessions")
  await expectValue(page, "bounce-rate")
  // Since kansoku's IR-9, page views count every page of the visits from the source.
  await expectValue(page, "page-views")
  const pages = page.getByTestId("breakdown-pages")
  await expect(pages.getByRole("radio")).toHaveText(["Top", "Entry", "Exit"])
  await expect(pages.getByTestId("ranked-row").first()).toBeVisible()
  await expect(page.getByTestId("breakdown-devices")).toBeVisible()
  await expect(page.getByTestId("breakdown-locations")).toBeVisible()
  await expect(page.getByTestId("breakdown-channels")).toHaveCount(0)
  await expect(page.getByTestId("segment-explanation")).toContainText("every page they viewed")
  // No tab is current on a segment page.
  await expect(
    page.getByRole("navigation", { name: "Report tabs" }).locator("[aria-current]"),
  ).toHaveCount(0)

  await page.getByRole("button", { name: "Filter all reports" }).click()
  await expect(page).toHaveURL(/\/reports\/marketing\?/)
  await expect(page.getByTestId("report-filter-chip")).toHaveText("Channel: Organic search")
})

test("a page row opens a page segment: page views, not sessions", async ({ page }) => {
  await gotoShell(page, "/reports")
  const pageRow = page.getByTestId("breakdown-pages").getByTestId("ranked-row").first()
  const path = await pageRow.getByRole("rowheader").innerText()
  await pageRow.click()
  await expect(page).toHaveURL(/dimension=route/)
  await expect(page.getByRole("heading", { name: path, exact: true, level: 2 })).toBeVisible()
  await expectValue(page, "page-views")
  await expectBlocked(page, "sessions")
  await expect(page.getByTestId("breakdown-pages")).toHaveCount(0)
  await expect(page.getByRole("link", { name: "Back to Web" })).toBeVisible()
})

test("a referrer that is not set opens a segment titled Direct / none", async ({ page }) => {
  await gotoShell(page, "/reports/marketing")
  await row(page, "sources", "Direct / none").click()
  await expect(page.getByRole("heading", { name: "Direct / none", level: 2 })).toBeVisible()
  expect(new URL(page.url()).searchParams.get("value")).toBe("null")
  await expectValue(page, "sessions")
})

test("a device segment shows every headline tile", async ({ page }) => {
  await gotoShell(page, "/reports/segment?dimension=device_class&value=mobile&tab=web")
  for (const id of [
    "visitors",
    "page-views",
    "sessions",
    "bounce-rate",
    "session-length",
    "views-per-session",
  ]) {
    await expectValue(page, id)
  }
  await expect(page.getByTestId("breakdown-devices").getByRole("radio")).toHaveText([
    "Browser",
    "OS",
  ])
})

test("a row on a segment page keeps the segment as a report filter", async ({ page }) => {
  await gotoShell(page, "/reports/segment?dimension=channel&value=organic_search&tab=marketing")
  await row(page, "devices", "mobile").click()
  await expect(page.getByRole("heading", { name: "mobile", level: 2 })).toBeVisible()
  await expect(page.getByTestId("report-filter-chip")).toHaveText("Channel: Organic search")
})

test("the back link returns to the tab with the period", async ({ page }) => {
  await gotoShell(
    page,
    "/reports/segment?dimension=channel&value=email&tab=marketing&from=2026-10-01&to=2026-10-11",
  )
  await page.getByRole("link", { name: "Back to Marketing" }).click()
  await expect(page).toHaveURL(/\/reports\/marketing\?from=2026-10-01&to=2026-10-11$/)
})

test("Open in explorer opens the segment's sessions", async ({ page }) => {
  await gotoShell(page, "/reports/segment?dimension=channel&value=organic_search&tab=marketing")
  await page.getByRole("button", { name: "Open in explorer" }).click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/route=sessions/)
  await expect(page).toHaveURL(/organic_search/)
})

test("the segment's numbers are in the server-rendered HTML", async ({ page }) => {
  const html = await (
    await page.request.get("/reports/segment?dimension=channel&value=organic_search&tab=web")
  ).text()
  expect(html).toContain("Organic search")
  // Every headline figure honours a channel.
  expect(html.match(/data-testid="stat-value"/g)).toHaveLength(6)
})

test("a link without a segment says so", async ({ page }) => {
  await gotoShell(page, "/reports/segment")
  await expect(page.getByTestId("segment-missing")).toContainText("names no segment")
})

test("a source's segment shows key events credited to the visits it brought", async ({ page }) => {
  await createDefinition(page, keyEventDefinition("conversion", "user_registered"))
  const html = await (
    await page.request.get("/reports/segment?dimension=channel&value=organic_search&tab=web")
  ).text()
  expect(html).toContain('data-testid="report-tile-key-user_registered"')
  await gotoShell(page, "/reports/segment?dimension=channel&value=organic_search&tab=web")
  const goal = page.getByTestId("report-tile-key-user_registered")
  await expect(goal.getByTestId("stat-value")).toContainText("%")
  await expect(goal.getByTestId("stat-caption")).toContainText("of these visitors")
})

test("a page's segment has no key events", async ({ page }) => {
  await createDefinition(page, keyEventDefinition("conversion", "user_registered"))
  await gotoShell(page, "/reports/segment?dimension=route&value=%2Fpricing&tab=web")
  await expect(page.getByTestId("report-tile-page-views").getByTestId("stat-value")).toBeVisible()
  await expect(page.getByTestId("report-tile-key-user_registered")).toHaveCount(0)
})
