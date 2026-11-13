import {
  createAnalysis,
  expect,
  funnelInput,
  gotoShell,
  resetFake,
  retentionInput,
  test,
  trendInput,
  withoutAnalyses,
} from "./fixtures"

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

const cards = (page: import("@playwright/test").Page) => page.getByTestId("analysis-card")

async function seedThree(page: import("@playwright/test").Page) {
  await createAnalysis(page, trendInput())
  await createAnalysis(page, funnelInput())
  await createAnalysis(page, retentionInput())
}

test("lists saved analyses newest first with their kinds", async ({ page }) => {
  await seedThree(page)
  await gotoShell(page, "/insights")
  await expect(page.getByRole("heading", { name: "Insights", level: 1 })).toBeVisible()
  await expect(cards(page)).toHaveCount(3)
  await expect(cards(page).getByTestId("analysis-link")).toHaveText([
    "New visitor retention",
    "Visit to signup",
    "Daily active users",
  ])
  await expect(cards(page).getByTestId("analysis-kind")).toHaveText([
    "Retention",
    "Funnel",
    "Trends",
  ])
  await expect(cards(page).first().getByTestId("analysis-updated")).toContainText("Updated")
  await expect(cards(page).nth(1).getByTestId("analysis-description")).toHaveText(
    "From any page view to a signup",
  )
  const current = page
    .getByRole("navigation", { name: "Sections" })
    .locator('[aria-current="page"]')
  await expect(current).toHaveAttribute("aria-label", "Insights")
})

test("search and the kind toggle filter the cards and survive a reload", async ({ page }) => {
  await seedThree(page)
  await gotoShell(page, "/insights")
  await page.getByTestId("insights-search").fill("ACTIVE")
  await expect(page).toHaveURL(/q=ACTIVE/)
  await expect(cards(page)).toHaveCount(1)
  await expect(cards(page).getByTestId("analysis-link")).toHaveText("Daily active users")

  await page.getByTestId("insights-search").fill("")
  await expect(cards(page)).toHaveCount(3)
  await page.getByTestId("insights-kind").getByRole("radio", { name: "Retention" }).click()
  await expect(page).toHaveURL(/kind=retention/)
  await expect(cards(page)).toHaveCount(1)
  await page.reload()
  await expect(cards(page)).toHaveCount(1)
  await expect(cards(page).getByTestId("analysis-kind")).toHaveText("Retention")

  await page.getByTestId("insights-search").fill("signup")
  await expect(page.getByTestId("insights-no-match")).toBeVisible()
  await page.getByTestId("insights-clear").click()
  await expect(cards(page)).toHaveCount(3)
})

test("a card opens its analysis in the Explorer", async ({ page }) => {
  await seedThree(page)
  await gotoShell(page, "/insights")
  await cards(page).filter({ hasText: "Visit to signup" }).getByTestId("analysis-link").click()
  await expect(page).toHaveURL(/\/explore\/[0-9a-f-]{36}/)
  await expect(page.getByLabel("step 2", { exact: true })).toHaveValue("signup")
})

test("New analysis opens an empty tab of the chosen kind", async ({ page }) => {
  await gotoShell(page, "/insights")
  await expect(page.getByTestId("insights-empty")).toBeVisible()
  await page.getByTestId("new-analysis").click()
  await expect(page.getByRole("menuitem", { name: /Trends/ })).toContainText("over time")
  await page.getByRole("menuitem", { name: /Funnel/ }).click()
  await expect(page).toHaveURL(/\/explore\/[0-9a-f-]{36}/)
  await expect(page.getByTestId("funnel-builder")).toBeVisible()
})

test("a kansoku without saved analyses says so and still opens new ones", async ({ page }) => {
  await withoutAnalyses(page)
  await gotoShell(page, "/insights")
  await expect(page.getByTestId("insights-unavailable")).toContainText("saved-analysis resource")
  await page.getByTestId("new-analysis").click()
  await page.getByRole("menuitem", { name: /Retention/ }).click()
  await expect(page.getByTestId("retention-builder")).toBeVisible()
})
