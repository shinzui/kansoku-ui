import { chart, expect, gotoShell, test } from "./fixtures"

const TAB = "00000000-0000-4000-8000-0000000000ff"
const fixed = (route: string, extra = "") =>
  `/explore/${TAB}?tabKind=metric&route=${route}&from=2026-07-01&to=2026-07-31&timeGrain=day&filters=%5B%5D${extra}`
const BY_SOURCE = "&groupBy=%5B%22source%22%5D"
const BY_SOURCE_AND_PLAN = "&groupBy=%5B%22source%22%2C%22prop%3Aplan%22%5D"
const radio = (page: Parameters<typeof gotoShell>[0], name: string) =>
  page.getByRole("radio", { name, exact: true })

test("two groupings offer a treemap that draws tiles", async ({ page }) => {
  await gotoShell(page, fixed("events", BY_SOURCE_AND_PLAN))
  await expect(chart(page)).toBeVisible()
  await radio(page, "Treemap").click()
  await expect(page).toHaveURL(/kind=treemap/)
  await expect(
    chart(page).locator(".ts-chart__treemap rect, .ts-chart__rect rect").first(),
  ).toBeVisible()
  await expect(page.getByTestId("treemap-warning")).toContainText("Each tile is the total")
  await expect(page.getByTestId("treemap-warning")).not.toContainText("overlap")
})

test("lifecycle opens diverging, with dormant users below the axis", async ({ page }) => {
  await gotoShell(page, fixed("lifecycle"))
  await expect(chart(page)).toBeVisible()
  await expect(radio(page, "Diverging")).toBeChecked()
  const bars = chart(page).locator(".ts-chart__bar rect")
  await expect(bars.first()).toBeVisible()
  // Thirty days of four statuses, and the net line over them.
  await expect(bars).toHaveCount(30 * 4)
  await expect(chart(page).locator("g.ts-chart__line")).toHaveCount(1)
  // A tooltip and the table print counts, never a negative.
  await radio(page, "Table").click()
  await expect(page.getByTestId("result-table")).not.toContainText("−")
})

test("lifecycle's waterfall shows four bars, and why returning is not one", async ({ page }) => {
  await gotoShell(page, fixed("lifecycle", "&kind=waterfall"))
  await expect(chart(page)).toBeVisible()
  await expect(chart(page).locator(".ts-chart__bar rect")).toHaveCount(4)
  await expect(chart(page)).toContainText("Net change")
  await expect(page.getByTestId("waterfall-warning")).toContainText("Returning users")
})

test("a grouped additive metric walks from the previous period to the current", async ({
  page,
}) => {
  await gotoShell(page, fixed("events", BY_SOURCE))
  await expect(chart(page)).toBeVisible()
  await radio(page, "Waterfall").click()
  await expect(page).toHaveURL(/kind=waterfall/)
  await expect(chart(page)).toContainText("Previous")
  await expect(chart(page)).toContainText("Current")
  // Previous, four sources, current.
  await expect(chart(page).locator(".ts-chart__bar rect")).toHaveCount(6)
  await expect(page.getByText("Dashed: previous period")).toHaveCount(0)
})

test("unique users offer a treemap with the overlap notice, and no waterfall", async ({ page }) => {
  await gotoShell(page, fixed("users", BY_SOURCE))
  await expect(chart(page)).toBeVisible()
  await expect(radio(page, "Waterfall")).toHaveCount(0)
  await radio(page, "Treemap").click()
  await expect(page.getByTestId("treemap-warning")).toContainText("Groups can overlap")
  await expect(page.getByTestId("treemap-warning")).toContainText("daily average")
})

test("rates offer neither", async ({ page }) => {
  await gotoShell(page, fixed("sessions", `${BY_SOURCE}&measure=bounce_rate`))
  await expect(chart(page)).toBeVisible()
  await expect(radio(page, "Treemap")).toHaveCount(0)
  await expect(radio(page, "Waterfall")).toHaveCount(0)
})
