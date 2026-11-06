import { chart, choose, expect, gotoShell, test } from "./fixtures"

const TAB = "00000000-0000-4000-8000-0000000000ee"
const fixed = (route: string, extra = "") =>
  `/explore/${TAB}?tabKind=metric&route=${route}&from=2026-07-01&to=2026-07-31&timeGrain=day&filters=%5B%5D${extra}`

const compareMetrics = async (page: Parameters<typeof choose>[0]) => {
  await choose(page, /Compare/, "Metrics")
}

async function addBounceRate(page: Parameters<typeof choose>[0]) {
  await compareMetrics(page)
  await page.getByRole("button", { name: "Add metric" }).click()
  const row = page.getByTestId("added-metric")
  await row.getByRole("button", { name: /Added metric 1/ }).click()
  await page.getByRole("option", { name: "Sessions", exact: true }).click()
  await row.getByRole("button", { name: /Measure/ }).click()
  await page.getByRole("option", { name: "Bounce rate" }).click()
}

test("stickiness opens in panels, with its ratio as a percentage", async ({ page }) => {
  await gotoShell(page, fixed("stickiness"))
  await expect(chart(page)).toBeVisible()
  await expect(page.getByRole("radio", { name: "Panels" })).toBeChecked()
  await expect(chart(page)).toContainText("%")
  await expect(chart(page)).toContainText("ratio")
})

test("a second metric becomes a panel in its own units", async ({ page }) => {
  await gotoShell(page, fixed("sessions"))
  await expect(chart(page)).toBeVisible()
  await addBounceRate(page)
  await expect(page).toHaveURL(/compose=/)
  await expect(page.getByRole("radio", { name: "Panels" })).toBeChecked()
  await expect(chart(page)).toContainText("Sessions")
  await expect(chart(page)).toContainText("Bounce rate")
  await expect(chart(page)).toContainText("%")
  await expect(page.locator("label", { hasText: "Compare with previous period" })).toHaveAttribute(
    "data-disabled",
    "true",
  )

  await page.reload()
  await expect(chart(page)).toBeVisible()
  await expect(chart(page)).toContainText("Bounce rate")

  await page.getByRole("radio", { name: "Table", exact: true }).click()
  await expect(
    page.getByTestId("result-table").getByRole("columnheader", { name: "metric" }),
  ).toBeVisible()
})

test("an added metric the tab's grain cannot draw is refused with a reason", async ({ page }) => {
  await gotoShell(page, fixed("sessions").replace("timeGrain=day", "timeGrain=week"))
  await expect(chart(page)).toBeVisible()
  await compareMetrics(page)
  await page.getByRole("button", { name: "Add metric" }).click()
  const row = page.getByTestId("added-metric")
  await row.getByRole("button", { name: /Added metric 1/ }).click()
  await page.getByRole("option", { name: "Users", exact: true }).click()
  await expect(page).toHaveURL(/compose=.*users/)
  await row.getByRole("button", { name: /Window/ }).click()
  await page.getByRole("option", { name: "Rolling 7 days" }).click()
  await expect(page.getByTestId("metric-refused")).toContainText("week grain")
  await expect(page).not.toHaveURL(/rolling7/)
})

test("a metric already on the chart is refused", async ({ page }) => {
  await gotoShell(page, fixed("events"))
  await expect(chart(page)).toBeVisible()
  await compareMetrics(page)
  await page.getByRole("button", { name: "Add metric" }).click()
  const row = page.getByTestId("added-metric")
  await row.getByRole("button", { name: /Added metric 1/ }).click()
  await page.getByRole("option", { name: "Events", exact: true }).click()
  await expect(page.getByTestId("metric-refused")).toContainText("already on this chart")
})

test("stickiness cannot take a second metric, and says why", async ({ page }) => {
  await gotoShell(page, fixed("stickiness"))
  await expect(chart(page)).toBeVisible()
  await compareMetrics(page)
  await expect(page.getByTestId("metric-compare-blocked")).toContainText("several series")
  await expect(page.getByRole("button", { name: "Add metric" })).toHaveCount(0)
})

test("a scatter draws two metrics across one dimension, each axis saying its rule", async ({
  page,
}) => {
  await gotoShell(page, fixed("sessions", "&groupBy=%5B%22channel%22%5D"))
  await expect(chart(page)).toBeVisible()
  await addBounceRate(page)
  await page.getByRole("radio", { name: "Scatter" }).click()
  await expect(page).toHaveURL(/kind=scatter/)
  await expect(chart(page).locator(".ts-chart__dot circle")).toHaveCount(7)
  await expect(chart(page)).toContainText("Sessions (total)")
  await expect(chart(page)).toContainText("Bounce rate (daily average)")
  await expect(chart(page)).toContainText("organic_search")
})

test("without a grouping a scatter is not offered", async ({ page }) => {
  await gotoShell(page, fixed("sessions"))
  await expect(chart(page)).toBeVisible()
  await addBounceRate(page)
  await expect(page.getByRole("radio", { name: "Panels" })).toBeVisible()
  await expect(page.getByRole("radio", { name: "Scatter" })).toHaveCount(0)
})
