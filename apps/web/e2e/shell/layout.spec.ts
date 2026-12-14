import { expect, gotoShell, test } from "./fixtures"

const PAGES: [path: string, heading: string, section: string][] = [
  ["/", "Overview", "Overview"],
  ["/reports", "Reports", "Reports"],
  ["/insights", "Insights", "Insights"],
  ["/insights/abc", "This analysis no longer exists", "Insights"],
  ["/users", "Users", "Users"],
  ["/cohorts", "Cohorts", "Cohorts"],
  ["/cohorts/abc", "Cohort", "Cohorts"],
  ["/saved-metrics", "Saved metrics", "Saved metrics"],
  ["/saved-metrics/new", "New definition", "Saved metrics"],
  ["/saved-metrics/abc", "Saved metric", "Saved metrics"],
  ["/events", "Events", "Events"],
  ["/events/page_view", "page_view", "Events"],
  ["/settings", "Settings", "Settings"],
]

for (const [path, heading, section] of PAGES) {
  test(`${path} renders its page and the rail marks ${section}`, async ({ page }) => {
    await gotoShell(page, path)
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible()
    const current = page
      .getByRole("navigation", { name: "Sections" })
      .locator('[aria-current="page"]')
    await expect(current).toHaveAttribute("aria-label", section)
  })
}

test("explore redirects to a tab and marks its section", async ({ page }) => {
  await gotoShell(page, "/explore")
  await expect(page).toHaveURL(/\/explore\/[0-9a-f-]{36}/)
  const current = page
    .getByRole("navigation", { name: "Sections" })
    .locator('[aria-current="page"]')
  await expect(current).toHaveAttribute("aria-label", "Explore")
})

test("rail links navigate client-side", async ({ page }) => {
  await gotoShell(page, "/")
  await page.evaluate(() => {
    ;(window as unknown as { marker: boolean }).marker = true
  })
  await page.getByRole("link", { name: "Cohorts" }).click()
  await expect(page.getByRole("heading", { name: "Cohorts", level: 1 })).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { marker?: boolean }).marker)).toBe(true)
})

test("a page without a panel explains the empty sidebar", async ({ page }) => {
  await gotoShell(page, "/settings")
  await expect(page.getByText("No options for this page")).toBeVisible()
})

test("an unknown address renders the not-found page", async ({ page }) => {
  await page.goto("/nope")
  await expect(page.getByRole("heading", { name: "Not found", level: 1 })).toBeVisible()
})

// This project runs without a Meibo directory (ADR-17): Teams exists only with one.
test("without a directory the rail has no Teams and /teams is not found", async ({ page }) => {
  await gotoShell(page, "/users")
  const rail = page.getByRole("navigation", { name: "Sections" })
  await expect(rail.getByRole("link", { name: "Users" })).toBeVisible()
  await expect(rail.getByRole("link", { name: "Teams" })).toHaveCount(0)
  for (const path of ["/teams", "/teams/team_00eng"]) {
    await page.goto(path)
    await expect(page.getByRole("heading", { name: "Not found", level: 1 })).toBeVisible()
    await expect(page.getByTestId("teams-page")).toHaveCount(0)
  }
})
