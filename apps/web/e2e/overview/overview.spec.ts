import { expect, FAKE, gotoShell, resetFake, test } from "../shell/fixtures"

const TILES = ["events", "users", "page-views", "sessions", "bounce-rate", "revenue"]

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("the tile values are in the server-rendered HTML", async ({ page }) => {
  const html = await (await page.request.get("/")).text()
  for (const title of ["Events", "Active users", "Page views", "Bounce rate", "Revenue"]) {
    expect(html).toContain(title)
  }
  expect(html).toContain('data-testid="stat-value"')
})

test("renders the tiles, their deltas, and the panels", async ({ page }) => {
  await gotoShell(page, "/")
  await expect(page.getByTestId("overview-range")).toContainText("Default")
  for (const id of TILES) {
    await expect(page.getByTestId(`tile-${id}`).getByTestId("stat-value")).toBeVisible()
  }
  await expect(page.getByTestId("tile-events").getByTestId("stat-delta")).toContainText(
    "previous 30 days",
  )
  await expect(page.getByTestId("tile-bounce-rate").getByTestId("stat-value")).toContainText("%")
  for (const panel of ["events-by-name", "acquisition", "lifecycle"]) {
    await expect(page.getByTestId(`panel-${panel}`).locator("svg.ts-chart")).toBeVisible()
  }
  await expect(page.getByTestId("overview-explanation")).toBeVisible()
})

test("a failing tile shows its code, and the others still render", async ({ page }) => {
  await page.request.post(`${FAKE}/__fake/fail`, { data: { routes: ["users"] } })
  await gotoShell(page, "/")
  await expect(page.getByTestId("tile-users").getByTestId("chart-error")).toContainText(
    "query_resource_limit",
  )
  await expect(page.getByTestId("tile-events").getByTestId("stat-value")).toBeVisible()
})

test("a tile opens in the explorer with the same query", async ({ page }) => {
  await gotoShell(page, "/")
  await page.getByRole("button", { name: "Open Page views in explorer" }).click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/route=page-views/)
  await expect(page.getByRole("tab", { name: /Page views/ })).toHaveAttribute(
    "aria-selected",
    "true",
  )
})

test("a panel opens in the explorer grouped, in its chart kind", async ({ page }) => {
  await gotoShell(page, "/")
  await page.getByRole("button", { name: "Open Events by name in explorer" }).click()
  await expect(page).toHaveURL(/kind=column-stacked/)
  await expect(page).toHaveURL(/groupBy=.*event_name/)
  await expect(page.getByTestId("query-panel")).toBeVisible()
  await expect(
    page
      .getByRole("radiogroup", { name: "Chart kind" })
      .getByRole("radio", { name: "Stacked column" }),
  ).toBeChecked()
})

test("bounce agrees with session weighting in server HTML, browser, and Reports", async ({
  page,
}) => {
  const today = new Date(new Date().toISOString().slice(0, 10))
  const day = (offset: number) =>
    new Date(today.getTime() - offset * 86_400_000).toISOString().slice(0, 10)
  const from = day(30)
  const to = day(0)
  async function answer(measure: string) {
    const response = await page.request.get(
      `${FAKE}/metrics/sessions?from=${from}&to=${to}&timeGrain=day&measure=${measure}`,
      {
        headers: { Authorization: "Bearer ksk_s_fake" },
      },
    )
    expect(response.status()).toBe(200)
    return (await response.json()) as { points: { bucket: string; value: number }[] }
  }
  const rates = await answer("bounce_rate")
  const counts = await answer("count")
  const weights = new Map(counts.points.map((point) => [point.bucket, point.value]))
  let numerator = 0
  let denominator = 0
  for (const point of rates.points) {
    const weight = weights.get(point.bucket)
    if (weight === undefined) continue
    numerator += point.value * weight
    denominator += weight
  }
  expect(denominator).toBeGreaterThan(0)
  const expected = `${((100 * numerator) / denominator).toFixed(1)}%`
  const html = await (await page.request.get("/")).text()
  expect(
    html.match(/data-testid="tile-bounce-rate"[\s\S]*?data-testid="stat-value"[^>]*>([^<]*)</)?.[1],
  ).toBe(expected)
  await gotoShell(page, "/")
  const bounce = page.getByTestId("tile-bounce-rate")
  await expect(bounce.getByTestId("stat-value")).toHaveText(expected)
  await expect(bounce.getByLabel("Bounce rate trend")).toBeVisible()
  await page.getByRole("button", { name: "Open Bounce rate in explorer" }).click()
  await expect(page).toHaveURL(/route=sessions/)
  await expect(page).toHaveURL(/measure=bounce_rate/)
  await expect(page).toHaveURL(/timeGrain=day/)
  await gotoShell(page, `/reports?from=${from}&to=${to}`)
  await expect(page.getByTestId("report-tile-bounce-rate").getByTestId("stat-value")).toHaveText(
    expected,
  )
})
