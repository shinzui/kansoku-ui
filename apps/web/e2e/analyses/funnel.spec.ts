import { chart, expect, fillFunnelSteps, openKind, panel, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await openKind(page, "Funnel", "funnel-builder")
})

test("two blank steps send nothing and say why", async ({ page }) => {
  await expect(page.getByTestId("query-problems")).toContainText("cannot be blank")
  await expect(page.getByRole("button", { name: "Run" })).toBeDisabled()
  await expect(page.getByTestId("query-blocked")).toBeVisible()
})

test("builds a funnel, with conversion on the bars and the query in the URL", async ({ page }) => {
  await fillFunnelSteps(page, ["page_view", "payment_completed"])
  await expect(chart(page)).toBeVisible()
  await expect(panel(page).locator(".ts-chart__bar rect")).toHaveCount(2)
  await expect(chart(page)).toContainText("%")
  await expect(page).toHaveURL(/tabKind=funnel/)
  await expect(page).toHaveURL(/steps=.*page_view/)
})

test("steps reorder, and an exclusion may not repeat one", async ({ page }) => {
  await fillFunnelSteps(page, ["page_view", "payment_completed"])
  await page.getByRole("button", { name: "Move step 2 up" }).click()
  await expect(page.getByLabel("step 1", { exact: true })).toHaveValue("payment_completed")
  await page.getByRole("button", { name: "Add exclusion" }).click()
  await page.getByLabel("exclusion 1", { exact: true }).fill("page_view")
  await expect(page.getByTestId("query-problems")).toContainText("cannot also be a step")
})

test("strict mode refuses an event filter before the request", async ({ page }) => {
  await fillFunnelSteps(page, ["page_view", "payment_completed"])
  await expect(chart(page)).toBeVisible()
  await page.getByRole("button", { name: /Add filter/ }).click()
  await page.getByLabel("Filter value", { exact: true }).fill("web")
  await page
    .getByRole("radiogroup", { name: "Mode" })
    .getByRole("radio", { name: "Strict" })
    .click()
  await expect(page.getByTestId("Mode-description")).toContainText("adjacent")
  await expect(page.getByTestId("query-problems")).toContainText("only user-trait")
  await expect(page.getByRole("button", { name: "Run" })).toBeDisabled()
})

test("totals caption the attempts, and timing has its table", async ({ page }) => {
  await fillFunnelSteps(page, ["page_view", "payment_completed"])
  await page.getByRole("radio", { name: "Total attempts" }).click()
  await expect(page.getByTestId("funnel-entries")).toContainText("attempts")
  await page.getByRole("radio", { name: "Time to convert" }).click()
  await expect(page.getByTestId("timing-table")).toContainText("payment_completed")
  await expect(page.getByTestId("timing-table")).toContainText(/\d+(m|s)/)
})

test("a grouped funnel has one bar per group and step, and attribution for properties", async ({
  page,
}) => {
  await fillFunnelSteps(page, ["payment_completed", "subscription_started"])
  await page
    .getByTestId("funnel-builder")
    .getByRole("button", { name: /Group by/ })
    .first()
    .click()
  await page.getByRole("option", { name: "prop:plan" }).click()
  await expect(page.getByRole("button", { name: /Attribution/ })).toBeVisible()
  await expect(page.getByRole("group", { name: "Series visibility" })).toBeVisible()
  await expect(panel(page).locator(".ts-chart__bar rect").nth(3)).toBeAttached()
})

test("a bar opens the point inspector", async ({ page }) => {
  await fillFunnelSteps(page, ["page_view", "payment_completed"])
  await expect(chart(page)).toBeVisible()
  await chart(page).focus()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/sheet=point/)
  await expect(page.getByTestId("point-step")).toContainText(/page_view|payment_completed/)
})

test("the table shows the raw points", async ({ page }) => {
  await fillFunnelSteps(page, ["page_view", "payment_completed"])
  await page.getByRole("radio", { name: "Table", exact: true }).click()
  await expect(page.getByTestId("result-table").getByRole("row")).toHaveCount(3)
})
