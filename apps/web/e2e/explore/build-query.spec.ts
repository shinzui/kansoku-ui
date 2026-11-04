import { chart, choose, expect, openMetricTab, searchOf, test } from "./fixtures"

test("builds a page-views-by-route query through the UI", async ({ page }) => {
  await openMetricTab(page)
  await expect(chart(page)).toBeVisible()
  await choose(page, /Group by/, "route")
  await expect(page.locator('[data-testid="result-panel"] g.ts-chart__line').nth(1)).toBeVisible()
  await expect(page).toHaveURL(/route=page-views/)
  await expect(page).toHaveURL(/groupBy/)
  expect(JSON.stringify(searchOf(page).get("groupBy"))).toContain("route")
  expect(searchOf(page).get("tabKind")).toBe("metric")
})

test("a copied URL renders the same chart in a fresh context", async ({ page, browser }) => {
  await openMetricTab(page)
  await choose(page, /Group by/, "source")
  await expect(page).toHaveURL(/groupBy/)
  await expect(page.locator('[data-testid="result-panel"] g.ts-chart__line').nth(1)).toBeVisible()
  const summary = await page.getByTestId("result-summary").textContent()

  const fresh = await browser.newContext()
  const other = await fresh.newPage()
  await other.goto(page.url())
  await other.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await expect(other.getByTestId("result-summary")).toHaveText(summary ?? "")
  await expect(other.locator('[data-testid="result-panel"] g.ts-chart__line').nth(1)).toBeVisible()
  await fresh.close()
})

test("switching route applies its defaults, and conversion takes no grain", async ({ page }) => {
  await openMetricTab(page)
  await choose(page, / Metric$/, "Acquisition")
  await expect(page).toHaveURL(/groupBy=.*channel/)
  await choose(page, / Metric$/, "Signup conversion")
  await expect(page).not.toHaveURL(/timeGrain/)
  await expect(page.getByRole("button", { name: /Time grain/ })).toHaveCount(0)
  await expect(page.getByTestId("stat-value")).toBeVisible()
})

test("a rolling users window forces the day grain", async ({ page }) => {
  await openMetricTab(page)
  await choose(page, / Metric$/, "Users")
  await expect(page.getByTestId("closed-day-note")).toBeVisible()
  await choose(page, /Time grain/, "Week")
  await expect(page).toHaveURL(/timeGrain=week/)
  await choose(page, / Window$/, "Rolling 7 days")
  await expect(page).toHaveURL(/timeGrain=day/)
  await expect(page).toHaveURL(/window=rolling7/)
})

test("a filter narrows the answer", async ({ page }) => {
  await openMetricTab(page)
  await choose(page, /Group by/, "source")
  await page.getByRole("button", { name: /Add filter/ }).click()
  await choose(page, /Filter dimension/, "source")
  await page.getByLabel("Filter value", { exact: true }).fill("web")
  await expect(page).toHaveURL(/filters/)
  await expect(page.locator('[data-testid="result-panel"] g.ts-chart__line')).toHaveCount(1)
})

test("the event filter unlocks event properties on the events route", async ({ page }) => {
  await openMetricTab(page)
  await choose(page, / Metric$/, "Events")
  await expect(page.getByTestId("property-scope-note").first()).toBeVisible()
  await page
    .getByRole("button", { name: /Group by/ })
    .first()
    .click()
  await expect(page.getByRole("option", { name: "source", exact: true })).toBeVisible()
  await expect(page.getByRole("option", { name: "prop:amount" })).toHaveCount(0)
  await page.keyboard.press("Escape")
  await page.getByRole("button", { name: /Add filter/ }).click()
  await choose(page, /Filter dimension/, "event_name")
  await page.getByLabel("Filter value", { exact: true }).fill("payment_completed")
  await expect(page.getByTestId("property-scope-note")).toHaveCount(0)
  await page
    .getByRole("button", { name: /Group by/ })
    .first()
    .click()
  await expect(page.getByRole("option", { name: "prop:amount" })).toBeVisible()
})
