import type { Page } from "@playwright/test"

import { expect, FAKE, gotoShell, resetFake, test } from "../shell/fixtures"

// IR-2: filter and break down Reports by site (URL host), against the fake's three hosts.

const SITE = "docs.example.com"
const SITE_FILTER = encodeURIComponent(JSON.stringify([{ dimension: "host", value: SITE }]))
const AGGREGATES = /^\/metrics\/(sessions|page-views|custom|acquisition|users|events)$/

const sites = (page: Page) => page.getByTestId("breakdown-sites")
const chip = (page: Page) => page.getByTestId("report-filter-chip")

interface Logged {
  path: string
  query: string
}

/** The aggregate requests the fake received since the last reset, with their filter terms. */
async function aggregateRequests(page: Page) {
  const log = (await (await page.request.get(`${FAKE}/__fake/requests`)).json()) as Logged[]
  return log
    .filter((entry) => AGGREGATES.test(entry.path))
    .map((entry) => ({
      path: entry.path,
      terms: new URLSearchParams(entry.query)
        .getAll("filter")
        .map((text) => JSON.parse(text) as { dimension?: string; op?: string; value?: unknown }),
    }))
}

async function clearLog(page: Page) {
  await page.request.post(`${FAKE}/__fake/reset`)
}

/** Every aggregate request since the reset carries the site filter, and none `session:host`. */
async function expectEveryRequestScoped(page: Page) {
  const requests = await aggregateRequests(page)
  expect(requests.length).toBeGreaterThan(0)
  for (const request of requests) {
    expect(request.terms, request.path).toContainEqual({ dimension: "host", op: "eq", value: SITE })
    expect(
      request.terms.some((term) => term.dimension === "session:host"),
      request.path,
    ).toBe(false)
  }
  return requests
}

async function expectNoTileBlocked(page: Page) {
  await expect(page.getByTestId(/^report-tile-/).first()).toBeVisible()
  await expect(page.getByText(/^Not available with a/)).toHaveCount(0)
}

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("the Sites panel ranks each host with visitors, sessions and page views", async ({ page }) => {
  await gotoShell(page, "/reports")
  const panel = sites(page)
  await expect(panel.getByTestId("ranked-row")).toHaveCount(4)
  for (const header of ["Site", "Visitors", "Sessions", "Page views"]) {
    await expect(panel.getByRole("columnheader", { name: header })).toBeVisible()
  }
  for (const host of ["www.example.com", "app.example.com", SITE]) {
    await expect(panel.getByTestId("ranked-row").filter({ hasText: host })).toHaveCount(1)
  }
  // An event without a URL has no host: its row is named, not blank (AC-5).
  await expect(panel.getByTestId("ranked-row").filter({ hasText: "No site" })).toHaveCount(1)
  // The rows are not additive, and a visit belongs to the site it started on (AC-4, AC-5).
  await expect(panel).toContainText("A visit counts under the site of its first page")
  await expect(panel).toContainText("a person on two sites is in both rows")
  await expect(panel.getByText(/total/i)).toHaveCount(0)
})

test("a site row opens its segment, and Filter all reports scopes every tab", async ({ page }) => {
  await gotoShell(page, "/reports")
  await sites(page).getByTestId("ranked-row").filter({ hasText: SITE }).click()
  await expect(page).toHaveURL(/\/reports\/segment\?/)
  const url = new URL(page.url())
  expect(url.searchParams.get("dimension")).toBe("host")
  expect(url.searchParams.get("value")).toBe(SITE)
  await expect(page.getByRole("heading", { name: SITE, level: 2 })).toBeVisible()
  await expect(page.getByTestId("segment-subtitle")).toHaveText(
    "Site · page views on this site, and visits that started on it",
  )
  await expect(page.getByTestId("segment-site-explanation")).toContainText(
    "count a visit under the site of its first page",
  )
  // Grouping a site's own report by site would be one row.
  await expect(page.getByTestId("breakdown-sites")).toHaveCount(0)
  await expectNoTileBlocked(page)

  await page.getByRole("button", { name: "Filter all reports" }).click()
  await expect(page).toHaveURL(/\/reports\?/)
  await expect(chip(page)).toHaveText(`Site: ${SITE}`)
  await expect(page.getByTestId("site-filter-note")).toContainText(
    "count a visit under the site of its first page",
  )

  // A reload keeps the chip, and every request it makes carries the site (AC-1, AC-3).
  await clearLog(page)
  await page.reload()
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await expect(chip(page)).toHaveText(`Site: ${SITE}`)
  await expectNoTileBlocked(page)
  await expect(page.getByTestId("breakdown-pages").getByTestId("ranked-row").first()).toBeVisible()
  const web = await expectEveryRequestScoped(page)
  expect(web.some((request) => request.path === "/metrics/sessions")).toBe(true)
  expect(web.some((request) => request.path === "/metrics/page-views")).toBe(true)
})

for (const [tab, path] of [
  ["Marketing", "/reports/marketing"],
  ["Health", "/reports/health"],
] as const) {
  test(`the ${tab} tab honours a site filter in every request`, async ({ page }) => {
    await clearLog(page)
    await gotoShell(page, `${path}?filter=${SITE_FILTER}`)
    await expect(chip(page)).toHaveText(`Site: ${SITE}`)
    await expectNoTileBlocked(page)
    await expect(
      page
        .getByTestId(/^breakdown-/)
        .first()
        .getByTestId("ranked-row")
        .first(),
    ).toBeVisible()
    await expectEveryRequestScoped(page)
  })
}

test("removing the site chip drops the filter from the URL and from kansoku's requests", async ({
  page,
}) => {
  await gotoShell(page, `/reports?filter=${SITE_FILTER}`)
  await expect(chip(page)).toHaveText(`Site: ${SITE}`)
  await clearLog(page)
  await page.getByRole("button", { name: `Remove Site: ${SITE} filter` }).click()
  await expect(chip(page)).toHaveCount(0)
  await expect(page).not.toHaveURL(/filter=/)
  await expect(page.getByTestId("site-filter-note")).toHaveCount(0)
  await expect(sites(page).getByTestId("ranked-row")).toHaveCount(4)
  const requests = await aggregateRequests(page)
  expect(requests.length).toBeGreaterThan(0)
  for (const request of requests) {
    expect(
      request.terms.some((term) => term.dimension === "host"),
      request.path,
    ).toBe(false)
  }
})

test("another filter keeps the site note away", async ({ page }) => {
  const mobile = encodeURIComponent(
    JSON.stringify([{ dimension: "device_class", value: "mobile" }]),
  )
  await gotoShell(page, `/reports?filter=${mobile}`)
  await expect(chip(page)).toHaveText("Device: mobile")
  await expect(page.getByTestId("site-filter-note")).toHaveCount(0)
})
