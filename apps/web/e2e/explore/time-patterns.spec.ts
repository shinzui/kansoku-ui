import { chart, expect, gotoShell, test } from "./fixtures"

const TAB = "00000000-0000-4000-8000-0000000000a1"
const at = (route: string, from: string, to: string, extra = "") =>
  `/explore/${TAB}?tabKind=metric&route=${route}&from=${from}&to=${to}&timeGrain=day&filters=%5B%5D${extra}`
const BY_SOURCE = "&groupBy=%5B%22source%22%5D"
const radio = (page: Parameters<typeof gotoShell>[0], name: string) =>
  page.getByRole("radio", { name, exact: true })

test("a long daily series offers a calendar that draws its days", async ({ page }) => {
  await gotoShell(page, at("page-views", "2026-05-01", "2026-07-31"))
  await expect(chart(page)).toBeVisible()
  await radio(page, "Calendar").click()
  await expect(page).toHaveURL(/kind=calendar/)
  await expect(chart(page).locator(".ts-chart__rect rect")).toHaveCount(91)
  await expect(page.getByTestId("calendar-warning")).toContainText("the highest day is")
  await expect(chart(page)).toContainText("Mon")
  await expect(chart(page)).toContainText("Jul")
})

test("a short daily series does not", async ({ page }) => {
  await gotoShell(page, at("page-views", "2026-07-01", "2026-07-08"))
  await expect(chart(page)).toBeVisible()
  await expect(radio(page, "Calendar")).toHaveCount(0)
})

test("an hourly series offers a punchcard that says how it combined weeks", async ({ page }) => {
  const hourly = at("events", "2026-07-01", "2026-07-15").replace("timeGrain=day", "timeGrain=hour")
  await gotoShell(page, hourly)
  await expect(chart(page)).toBeVisible()
  await radio(page, "Punchcard").click()
  await expect(chart(page).locator(".ts-chart__rect rect")).toHaveCount(7 * 24)
  await expect(page.getByTestId("punchcard-warning")).toContainText("Hours are UTC")
  await expect(page.getByTestId("punchcard-warning")).toContainText("total over up to 2 weeks")
})

test("a punchcard of unique users averages rather than sums", async ({ page }) => {
  const hourly = at("users", "2026-07-01", "2026-07-15").replace("timeGrain=day", "timeGrain=hour")
  await gotoShell(page, hourly)
  await expect(chart(page)).toBeVisible()
  await radio(page, "Punchcard").click()
  await expect(page.getByTestId("punchcard-warning")).toContainText("average over up to 2 weeks")
})

test("a grouped series offers a bump, ranked with first place on top", async ({ page }) => {
  await gotoShell(page, at("events", "2026-07-01", "2026-07-31", BY_SOURCE))
  await expect(chart(page)).toBeVisible()
  await radio(page, "Bump").click()
  await expect(page).toHaveURL(/kind=bump/)
  // A line breaks where its group has no value, so a group can draw several paths.
  await expect(chart(page).locator("g.ts-chart__line").first()).toBeVisible()
  await expect(
    page.getByRole("group", { name: "Series visibility" }).getByRole("button"),
  ).toHaveCount(4)
  for (const source of ["web", "app", "service", "worker"]) {
    await expect(chart(page)).toContainText(source)
  }
})

test("a slope loads the previous period itself, and survives a reload", async ({ page }) => {
  await gotoShell(page, at("events", "2026-07-01", "2026-07-31", BY_SOURCE))
  await expect(chart(page)).toBeVisible()
  await radio(page, "Slope").click()
  await expect(page).toHaveURL(/kind=slope/)
  await expect(chart(page).locator(".ts-chart__link line, .ts-chart__link path")).toHaveCount(4)
  await expect(chart(page)).toContainText("%")
  await expect(
    page.locator("label", { hasText: "Compare with previous period" }).locator("input"),
  ).not.toBeChecked()
  await expect(page).not.toHaveURL(/compare=true/)
  await expect(page.getByText("Dashed: previous period")).toHaveCount(0)

  await page.reload()
  await expect(chart(page).locator(".ts-chart__link line, .ts-chart__link path")).toHaveCount(4)
})
