import { chart, expect, fillFunnelSteps, openKind, panel, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await openKind(page, "Experiment", "experiment-builder")
})

const measure = (page: import("@playwright/test").Page, name: string) =>
  page
    .getByRole("radiogroup", { name: "Measure" })
    .getByRole("radio", { name, exact: true })
    .click()

test("exposures draw one line per variant, with the caveat", async ({ page }) => {
  await page.getByLabel("Experiment", { exact: true }).fill("checkout_copy")
  await expect(panel(page).locator("g.ts-chart__line")).toHaveCount(2)
  await expect(page.getByTestId("experiment-caption")).toContainText("Approximate")
  await expect(page).toHaveURL(/experiment=checkout_copy/)
})

test("the experiment field suggests what the range observed", async ({ page }) => {
  await expect(
    page.locator('[data-testid="experiment-suggestions"] option').first(),
  ).toHaveAttribute("value", /checkout_copy|pricing_page/)
})

test("hour grain is greyed out for exposures", async ({ page }) => {
  await page.getByRole("button", { name: /Time grain/ }).click()
  await expect(page.getByRole("option", { name: "Hour" })).toHaveAttribute("aria-disabled", "true")
})

test("diagnostics draw assignments, with the full table beneath", async ({ page }) => {
  await measure(page, "Diagnostics")
  await expect(page.getByTestId("Measure-description")).toContainText("first-assignment")
  await expect(chart(page)).toBeVisible()
  await expect(panel(page).getByTestId("result-table")).toContainText("variant_share")
})

test("conversion needs an experiment and an event, and states there is no significance test", async ({
  page,
}) => {
  await measure(page, "Conversion")
  await expect(page.getByTestId("query-problems")).toContainText("Choose an experiment")
  await page.getByLabel("Experiment", { exact: true }).fill("checkout_copy")
  await expect(page.getByTestId("query-problems")).toContainText("Choose a conversion event")
  await page.getByLabel("Conversion event", { exact: true }).fill("payment_completed")
  await expect(chart(page)).toContainText("converted")
  await expect(page.getByTestId("experiment-caption")).toContainText("No significance test")
  await expect(panel(page).locator(".ts-chart__bar rect")).toHaveCount(4)
})

test("the funnel reuses the funnel's controls, per variant", async ({ page }) => {
  await page.getByLabel("Experiment", { exact: true }).fill("checkout_copy")
  await measure(page, "Funnel")
  await expect(page.getByLabel("Experiment", { exact: true })).toHaveValue("checkout_copy")
  await fillFunnelSteps(page, ["checkout_started", "payment_completed"])
  await expect(panel(page).locator(".ts-chart__bar rect")).toHaveCount(4)
  await expect(page.getByRole("group", { name: "Series visibility" })).toBeVisible()
})

test("grouping is limited to user traits outside the funnel", async ({ page }) => {
  await page
    .getByTestId("experiment-builder")
    .getByRole("button", { name: /Group by/ })
    .first()
    .click()
  await expect(page.getByRole("option", { name: "user:plan" })).toBeVisible()
  await expect(page.getByRole("option", { name: "source", exact: true })).toHaveCount(0)
})

test("a bad experiment name is refused", async ({ page }) => {
  await page.getByLabel("Experiment", { exact: true }).fill("Not Valid")
  await expect(page.getByTestId("query-problems")).toContainText("1 to 128")
})
