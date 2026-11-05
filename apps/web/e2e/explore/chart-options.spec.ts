import { chart, expect, FAKE, gotoShell, test } from "./fixtures"

const TAB = "00000000-0000-4000-8000-0000000000bb"
const grouped = (extra = "") =>
  `/explore/${TAB}?tabKind=metric&route=events&from=2026-07-01&to=2026-07-31&timeGrain=day&filters=%5B%5D&groupBy=%5B%22source%22%5D${extra}`

test("the series limit folds the rest, and survives a reload", async ({ page }) => {
  await gotoShell(page, grouped())
  await expect(chart(page)).toBeVisible()
  const legend = page.getByRole("group", { name: "Series visibility" }).getByRole("button")
  await expect(legend).toHaveCount(4)

  const options = page.getByTestId("chart-options")
  await options.getByLabel("Series limit").fill("2")
  await expect(page).toHaveURL(/top=2/)
  await expect(legend).toHaveCount(3)
  await expect(legend.filter({ hasText: "(other)" })).toHaveCount(1)

  await page.reload()
  await expect(chart(page)).toBeVisible()
  await expect(legend).toHaveCount(3)
  await expect(legend.filter({ hasText: "(other)" })).toHaveCount(1)
  await expect(page.getByTestId("chart-options").getByLabel("Series limit")).toHaveValue("2")

  // Clearing it returns to the default, and takes the key out of the URL.
  await page.getByTestId("chart-options").getByLabel("Series limit").fill("")
  await expect(page).not.toHaveURL(/top=/)
  await expect(legend).toHaveCount(4)
})

test("a limit out of bounds is explained and not applied", async ({ page }) => {
  await gotoShell(page, grouped())
  await expect(chart(page)).toBeVisible()
  await page.getByTestId("chart-options").getByLabel("Series limit").fill("1")
  await expect(page.getByTestId("chart-options").getByRole("alert")).toContainText("between 2")
  await expect(page).not.toHaveURL(/top=/)
})

test("data labels print values on a column chart", async ({ page }) => {
  await gotoShell(
    page,
    `/explore/${TAB}?tabKind=metric&route=events&from=2026-07-01&to=2026-07-06&timeGrain=day&filters=%5B%5D&kind=column`,
  )
  await expect(chart(page)).toBeVisible()
  const texts = () => chart(page).locator(".ts-chart__text text").count()
  expect(await texts()).toBe(0)
  await page.getByTestId("chart-options").locator("label", { hasText: "Data labels" }).click()
  await expect(page).toHaveURL(/labels=true/)
  await expect.poll(texts).toBeGreaterThan(0)
  await page.reload()
  await expect.poll(texts).toBeGreaterThan(0)
})

test("points appear on a line, and each option only where it has an effect", async ({ page }) => {
  await gotoShell(
    page,
    `/explore/${TAB}?tabKind=metric&route=events&from=2026-07-01&to=2026-07-06&timeGrain=day&filters=%5B%5D`,
  )
  await expect(chart(page)).toBeVisible()
  const options = page.getByTestId("chart-options")
  // Ungrouped and a line: no limit to set, no labels to print.
  await expect(options.getByLabel("Series limit")).toHaveCount(0)
  await expect(options.getByText("Data labels")).toHaveCount(0)
  await options.locator("label", { hasText: "Points on lines" }).click()
  await expect(page).toHaveURL(/points=true/)
  await expect(chart(page).locator(".ts-chart__dot circle").first()).toBeAttached()

  await page.getByRole("radio", { name: "Column", exact: true }).click()
  await expect(options.getByText("Points on lines")).toHaveCount(0)
  await expect(options.getByText("Data labels")).toBeVisible()

  // A table has nothing to adjust, so the panel steps aside.
  await page.getByRole("radio", { name: "Table", exact: true }).click()
  await expect(page.getByTestId("chart-options")).toHaveCount(0)
})

test("chart options never reach kansoku", async ({ page, request }) => {
  await gotoShell(page, grouped("&top=2&labels=true&points=true"))
  await expect(chart(page)).toBeVisible()
  const log = await (await request.get(`${FAKE}/__fake/requests`)).json()
  const paths: string[] = log.map(
    (entry: { url?: string; path?: string }) => entry.url ?? entry.path,
  )
  const metrics = paths.filter((path) => path.includes("/metrics/events"))
  expect(metrics.length).toBeGreaterThan(0)
  for (const path of metrics) {
    expect(path).not.toMatch(/[?&](top|labels|points)=/)
  }
})
