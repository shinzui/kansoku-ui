import { expect, FAKE, gotoShell, resetFake, test } from "../shell/fixtures"

const TILES = [
  ["visitors", "Visitors"],
  ["page-views", "Page views"],
  ["sessions", "Sessions"],
  ["bounce-rate", "Bounce rate"],
  ["session-length", "Session length"],
  ["views-per-session", "Views per session"],
] as const

const CHANNEL = encodeURIComponent(
  JSON.stringify([{ dimension: "channel", value: "organic_search" }]),
)
const MOBILE = encodeURIComponent(JSON.stringify([{ dimension: "device_class", value: "mobile" }]))
const PRICING = encodeURIComponent(JSON.stringify([{ dimension: "route", value: "/pricing" }]))

const tile = (page: import("@playwright/test").Page, id: string) =>
  page.getByTestId(`report-tile-${id}`)

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("the tile titles and values are in the server-rendered HTML", async ({ page }) => {
  const html = await (await page.request.get("/reports")).text()
  for (const [, title] of TILES) expect(html).toContain(title)
  expect(html.match(/data-testid="stat-value"/g)).toHaveLength(6)
})

test("is a section of the rail, highlighted when open", async ({ page }) => {
  await gotoShell(page, "/")
  await page.getByRole("link", { name: "Reports" }).click()
  await expect(page).toHaveURL(/\/reports$/)
  await expect(page.getByRole("heading", { name: "Reports", level: 1 })).toBeVisible()
  await expect(page.getByRole("link", { name: "Reports" })).toHaveAttribute("aria-current", "page")
  await expect(page.getByTestId("reports-explanation")).toBeVisible()
})

test("every tile shows a value and a delta against the previous period", async ({ page }) => {
  await gotoShell(page, "/reports")
  for (const [id] of TILES) {
    await expect(tile(page, id).getByTestId("stat-value")).toBeVisible()
    await expect(tile(page, id).getByTestId("stat-delta")).toContainText("previous period")
  }
  await expect(tile(page, "bounce-rate").getByTestId("stat-value")).toContainText("%")
})

/** The fake's answer to a query, asked directly as the app's server would. */
async function fakeAnswer(page: import("@playwright/test").Page, path: string) {
  const response = await page.request.get(`${FAKE}${path}`, {
    headers: { Authorization: "Bearer ksk_s_fake" },
  })
  expect(response.status()).toBe(200)
  return (await response.json()) as { points: { bucket: string | null; value: number }[] }
}

const count = (value: number) =>
  new Intl.NumberFormat(
    "en-US",
    value >= 10_000 ? { notation: "compact", maximumFractionDigits: 1 } : {},
  ).format(value)

test("the Visitors tile counts each person once over the period, below the sum of the days", async ({
  page,
}) => {
  const today = new Date(new Date().toISOString().slice(0, 10))
  const day = (offset: number) =>
    new Date(today.getTime() - offset * 86_400_000).toISOString().slice(0, 10)
  const visitors = `/metrics/custom?from=${day(30)}&to=${day(0)}&events=page_view&aggregation=unique_count`
  const whole = await fakeAnswer(page, `${visitors}&timeGrain=none`)
  const daily = await fakeAnswer(page, `${visitors}&timeGrain=day`)
  const total = whole.points[0]?.value ?? Number.NaN
  expect(whole.points).toHaveLength(1)
  expect(total).toBeLessThan(daily.points.reduce((sum, point) => sum + point.value, 0))

  const html = await (await page.request.get("/reports")).text()
  expect(html).toContain(count(total))
  await gotoShell(page, "/reports")
  await expect(tile(page, "visitors").getByTestId("stat-value")).toHaveText(count(total))
  await expect(page.getByTestId("report-main-subtitle")).toContainText(
    `${count(total)} visitors in this period`,
  )
})

test("choosing a period puts it in the URL and changes the numbers", async ({ page }) => {
  await gotoShell(page, "/reports")
  const value = tile(page, "page-views").getByTestId("stat-value")
  const before = await value.innerText()
  await page.getByRole("button", { name: /Period/ }).click()
  await page.getByRole("option", { name: "Last 7 days" }).click()
  await expect(page).toHaveURL(/from=/)
  const url = new URL(page.url())
  const from = new Date(`${url.searchParams.get("from")}T00:00:00Z`)
  const to = new Date(`${url.searchParams.get("to")}T00:00:00Z`)
  expect((to.getTime() - from.getTime()) / 86_400_000).toBe(7)
  await expect(value).not.toHaveText(before)
})

test("a link with a period no preset matches shows it as Custom", async ({ page }) => {
  await gotoShell(page, "/reports?from=2026-10-01&to=2026-10-11")
  await expect(page.getByRole("button", { name: /Period/ })).toContainText("Custom")
  await gotoShell(page, "/reports?from=2026-10-11&to=2026-10-01")
  await expect(page.getByTestId("report-notice")).toContainText("not a valid range")
})

test("a channel filter applies to every headline figure", async ({ page }) => {
  await gotoShell(page, `/reports?filter=${CHANNEL}`)
  for (const [id] of TILES) {
    await expect(tile(page, id).getByTestId("stat-value")).toBeVisible()
  }
  const chip = page.getByTestId("report-filter-chip")
  await expect(chip).toHaveText("Channel: Organic search")
  await page.getByRole("button", { name: "Remove Channel: Organic search filter" }).click()
  await expect(page).not.toHaveURL(/filter=/)
  await expect(tile(page, "page-views").getByTestId("stat-value")).toBeVisible()
})

test("a page filter applies to page views and visitors and blocks session figures", async ({
  page,
}) => {
  await gotoShell(page, `/reports?filter=${PRICING}`)
  for (const id of ["visitors", "page-views"]) {
    await expect(tile(page, id).getByTestId("stat-value")).toBeVisible()
  }
  for (const id of ["sessions", "bounce-rate", "session-length", "views-per-session"]) {
    await expect(tile(page, id).getByTestId("report-tile-blocked")).toContainText("Page")
    await expect(tile(page, id).getByTestId("stat-value")).toHaveCount(0)
  }
})

test("a filtered page-views tile opens in the explorer as a filter on the visit", async ({
  page,
}) => {
  await gotoShell(page, `/reports?filter=${CHANNEL}`)
  await page.getByRole("button", { name: "Open Page views in explorer" }).click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/session%3Achannel/)
  await expect(page.getByRole("button", { name: /Filter dimension/ })).toContainText(
    "channel (first page)",
  )
  await expect(page.getByLabel("Filter value", { exact: true })).toHaveValue("organic_search")
})

test("a device filter applies to every figure", async ({ page }) => {
  await gotoShell(page, `/reports?filter=${MOBILE}`)
  await expect(page.getByTestId("report-filter-chip")).toHaveText("Device: mobile")
  for (const [id] of TILES) {
    await expect(tile(page, id).getByTestId("stat-value")).toBeVisible()
  }
})

test("a failing route shows its code in its tiles, and the others still render", async ({
  page,
}) => {
  await page.request.post(`${FAKE}/__fake/fail`, { data: { routes: ["sessions"] } })
  await gotoShell(page, "/reports")
  for (const id of ["sessions", "bounce-rate", "session-length"]) {
    await expect(tile(page, id).getByTestId("chart-error")).toContainText("query_resource_limit")
  }
  await expect(tile(page, "page-views").getByTestId("stat-value")).toBeVisible()
})

test("a tile opens in the explorer with the same query", async ({ page }) => {
  await gotoShell(page, "/reports")
  await page.getByRole("button", { name: "Open Page views in explorer" }).click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/route=page-views/)
})

test("the main chart draws the period over the one before, by measure", async ({ page }) => {
  await gotoShell(page, "/reports")
  const chart = page.getByTestId("report-main-chart")
  await expect(chart.locator("svg.ts-chart")).toBeVisible()
  await expect.poll(() => chart.locator("g.ts-chart__line path").count()).toBeGreaterThanOrEqual(2)
  await expect(page.getByTestId("report-main-subtitle")).toContainText("the period before")
  await chart.getByRole("radio", { name: "Sessions" }).click()
  await expect(page).toHaveURL(/measure=sessions/)
  await expect(page.getByTestId("report-main-subtitle")).toContainText("total")
  await chart.getByRole("radio", { name: "Visitors" }).click()
  await expect(page).not.toHaveURL(/measure=/)
})

test("the main chart says when its measure cannot honour a filter", async ({ page }) => {
  await gotoShell(page, `/reports?filter=${PRICING}&measure=sessions`)
  const chart = page.getByTestId("report-main-chart")
  await expect(chart).toContainText("Not available with a Page filter")
  await chart.getByRole("radio", { name: "Page views" }).click()
  await expect(chart.locator("svg.ts-chart")).toBeVisible()
})

test("the main chart opens in the explorer with the comparison", async ({ page }) => {
  await gotoShell(page, "/reports?measure=page-views")
  await page.getByRole("button", { name: "Open Page views chart in explorer" }).click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/compare=true/)
  await expect(page).toHaveURL(/route=page-views/)
})

test("the Pages, Locations and Devices panels rank the fake's values", async ({ page }) => {
  await gotoShell(page, "/reports")
  const pages = page.getByTestId("breakdown-pages")
  await expect(pages.getByTestId("ranked-row")).toHaveCount(8)
  await expect(pages.getByRole("columnheader", { name: "Visitors" })).toBeVisible()
  await expect(pages.getByRole("columnheader", { name: "Page views" })).toBeVisible()
  await pages.getByRole("button", { name: "Show all 12" }).click()
  await expect(pages.getByTestId("ranked-row")).toHaveCount(12)

  await pages.getByRole("radio", { name: "Entry" }).click()
  await expect(pages.getByRole("columnheader", { name: "Bounce rate" })).toBeVisible()
  await expect(pages.getByTestId("ranked-row").first()).toContainText("%")
  await pages.getByRole("radio", { name: "Exit" }).click()
  await expect(pages.getByTestId("ranked-row").first()).toBeVisible()

  const locations = page.getByTestId("breakdown-locations")
  await expect(locations.getByTestId("ranked-row").first()).toBeVisible()
  await expect(locations).toContainText("Unknown")

  await expect(locations.getByRole("columnheader", { name: "Visitors" })).toBeVisible()

  const devices = page.getByTestId("breakdown-devices")
  await expect(devices.getByTestId("ranked-row")).toHaveCount(4)
  await expect(devices.getByRole("columnheader", { name: "Visitors" })).toBeVisible()
  await devices.getByRole("radio", { name: "Browser" }).click()
  await expect(devices.getByTestId("ranked-row").first()).toBeVisible()
  await expect(devices).toContainText("chrome")
})

test("a channel filter keeps the Top pages, counted inside the visits", async ({ page }) => {
  await gotoShell(page, `/reports?filter=${CHANNEL}`)
  const pages = page.getByTestId("breakdown-pages")
  await expect(pages.getByTestId("ranked-row").first()).toBeVisible()
  await expect(pages.getByRole("columnheader", { name: "Page views" })).toBeVisible()
  const devices = page.getByTestId("breakdown-devices")
  await expect(devices.getByRole("columnheader", { name: "Sessions" })).toBeVisible()
  await expect(devices.getByRole("columnheader", { name: "Page views" })).toBeVisible()
})

test("a page filter removes the session columns and says why", async ({ page }) => {
  await gotoShell(page, `/reports?filter=${PRICING}`)
  const devices = page.getByTestId("breakdown-devices")
  await expect(devices.getByTestId("breakdown-subtitle")).toContainText(
    "Sessions not shown: not available with a Page filter",
  )
  await expect(devices.getByRole("columnheader", { name: "Page views" })).toBeVisible()
  await expect(devices.getByRole("columnheader", { name: "Sessions" })).toHaveCount(0)
})

test("a panel opens its first column in the explorer as a bar chart", async ({ page }) => {
  await gotoShell(page, "/reports")
  await page.getByRole("button", { name: "Open Devices Device in explorer" }).click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/kind=bar/)
  await expect(page).toHaveURL(/groupBy=.*device_class/)
})

test("says when diagnostic events make bounce rate and session length unreliable", async ({
  page,
}) => {
  await gotoShell(page, "/reports")
  const notice = page.getByTestId("engagement-notice")
  await expect(notice).toContainText("This period and the one before include")
  await expect(notice).toContainText("counts as engagement")
  await expect(tile(page, "bounce-rate").getByTestId("stat-value")).toHaveText(/%$/)

  await gotoShell(page, "/reports?from=2025-06-01&to=2025-07-01")
  await expect(tile(page, "bounce-rate").getByTestId("stat-value")).toHaveText(/%$/)
  await expect(page.getByTestId("engagement-notice")).toHaveCount(0)

  await gotoShell(page, "/reports?from=2026-01-01&to=2026-01-15")
  await expect(page.getByTestId("engagement-notice")).toContainText("This period includes")

  await gotoShell(page, "/reports/marketing?from=2026-01-01&to=2026-01-15")
  await expect(page.getByTestId("engagement-notice")).toBeVisible()
  await gotoShell(page, "/reports/segment?dimension=device_class&value=mobile&tab=web")
  await expect(page.getByTestId("engagement-notice")).toBeVisible()
  await page.getByTestId("engagement-notice").getByRole("link", { name: "Health tab" }).click()
  await expect(page).toHaveURL(/\/reports\/health/)
})
