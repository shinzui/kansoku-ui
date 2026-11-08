import type { Page } from "@playwright/test"

import { createDefinition, expect, FAKE, gotoShell, resetFake, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

const form = (page: Page) => page.getByTestId("definition-form")

async function pickEvent(page: Page, label: string, name: string) {
  await form(page)
    .getByRole("list", { name: `${label} list` })
    .getByRole("button", { name })
    .click()
}

async function chooseAggregation(page: Page, label: string, option: string) {
  await form(page)
    .getByRole("button", { name: new RegExp(`${label}$`) })
    .click()
  const item = page.getByRole("option", { name: option, exact: true })
  await item.click()
  await expect(item).toBeHidden()
}

test("sum needs a property, and the definition's filter becomes kansoku's grammar", async ({
  page,
}) => {
  await gotoShell(page, "/saved-metrics")
  await page.getByRole("link", { name: "New definition" }).click()
  await form(page).getByLabel("Name", { exact: true }).fill("paid_revenue")
  await pickEvent(page, "events", "payment_completed")
  await chooseAggregation(page, "aggregation", "Sum")
  await page.getByRole("button", { name: "Create definition" }).click()
  await expect(form(page).getByTestId("field-error").first()).toContainText("numeric property")

  await page.getByLabel("property", { exact: true }).fill("amount")
  await form(page)
    .getByRole("button", { name: /Add filter/ })
    .click()
  await form(page)
    .getByRole("button", { name: /Filter dimension/ })
    .click()
  await page.getByRole("option", { name: "prop:plan" }).click()
  await form(page)
    .getByRole("button", { name: /Filter operator/ })
    .click()
  await page.getByRole("option", { name: "is any of" }).click()
  await form(page).getByLabel("Filter values").fill("pro, enterprise")
  await form(page).getByLabel("Filter values").press("Enter")
  await form(page)
    .getByRole("button", { name: /Group by/ })
    .first()
    .click()
  await page.getByRole("option", { name: "prop:plan" }).click()
  await form(page)
    .getByRole("button", { name: /Default time grain/ })
    .click()
  await page.getByRole("option", { name: "Day", exact: true }).click()
  await page.getByRole("button", { name: "Create definition" }).click()

  await expect(page).toHaveURL(/\/saved-metrics\/[0-9a-f-]{36}/)
  await expect(page.getByTestId("definition-summary")).toHaveText(
    "sum of amount over payment_completed by prop:plan, daily",
  )
  await page.getByText("Raw definition").click()
  await expect(page.getByTestId("definition-raw")).toContainText(
    'prop:plan:in:[\\"pro\\",\\"enterprise\\"]',
  )
})

test("creates a ratio, and the list summarizes it", async ({ page }) => {
  await gotoShell(page, "/saved-metrics/new")
  await form(page).getByLabel("Name", { exact: true }).fill("checkout_rate")
  await form(page).getByRole("radio", { name: "Ratio" }).click()
  await pickEvent(page, "Numerator events", "payment_completed")
  await chooseAggregation(page, "Numerator aggregation", "Unique count")
  await pickEvent(page, "Denominator events", "user_registered")
  await chooseAggregation(page, "Denominator aggregation", "Unique count")
  await page.getByRole("button", { name: "Create definition" }).click()
  await expect(page.getByTestId("definition-summary")).toHaveText(
    "unique_count of payment_completed ÷ unique_count of user_registered",
  )
  await gotoShell(page, "/saved-metrics")
  await expect(page.getByTestId("definitions-table").getByText("ratio")).toBeVisible()
})

test("a duplicate name renders kansoku's problem verbatim", async ({ page }) => {
  await createDefinition(page, {
    name: "taken",
    eventNames: ["page_view"],
    aggregation: "count",
    filters: [],
    groupBy: [],
  })
  await gotoShell(page, "/saved-metrics/new")
  await form(page).getByLabel("Name", { exact: true }).fill("taken")
  await pickEvent(page, "events", "page_view")
  await page.getByRole("button", { name: "Create definition" }).click()
  await expect(form(page).getByTestId("chart-error")).toContainText("invalid_metric")
})

test("run in explorer opens a custom tab that draws", async ({ page }) => {
  const { id } = await createDefinition(page, {
    name: "paid_revenue",
    eventNames: ["payment_completed"],
    aggregation: "sum",
    aggregationProperty: "amount",
    filters: [],
    groupBy: ["prop:plan"],
    timeGrain: "day",
  })
  await gotoShell(page, `/saved-metrics/${id}`)
  await page.getByRole("button", { name: "Run in explorer" }).click()
  await expect(page).toHaveURL(/route=custom/)
  await expect(page).toHaveURL(/metric=paid_revenue/)
  await expect(page.getByTestId("result-panel").locator("svg.ts-chart").first()).toBeVisible()
  await expect(page.getByRole("button", { name: "About this metric" })).toBeVisible()
  await page.getByRole("button", { name: "About this metric" }).click()
  await expect(page.getByRole("dialog")).toContainText("sum of amount over payment_completed")
})

test("edits and deletes", async ({ page }) => {
  const { id } = await createDefinition(page, {
    name: "before",
    eventNames: ["page_view"],
    aggregation: "count",
    filters: [],
    groupBy: [],
  })
  await gotoShell(page, `/saved-metrics/${id}`)
  await page.getByRole("button", { name: "Edit" }).click()
  await form(page).getByLabel("Name", { exact: true }).fill("after")
  await page.getByRole("button", { name: "Save definition" }).click()
  await expect(page.getByRole("heading", { name: /after/, level: 1 })).toBeVisible()
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await page.getByRole("button", { name: "Delete definition" }).click()
  await expect(page).toHaveURL(/\/saved-metrics$/)
  await expect(page.getByTestId("definitions-empty")).toBeVisible()
})

test("the hand-off prefills a revenue query and names what it dropped", async ({ page }) => {
  const from = JSON.stringify({
    route: "revenue",
    from: "2026-07-01",
    to: "2026-08-01",
    filters: [],
    groupBy: ["prop:plan"],
    includeBots: false,
  })
  await gotoShell(page, `/saved-metrics/new?from=${encodeURIComponent(from)}`)
  await expect(page.getByTestId("dropped")).toContainText("date range")
  await expect(
    form(page)
      .getByRole("list", { name: "events list" })
      .getByRole("button", { name: "payment_completed" }),
  ).toHaveAttribute("aria-pressed", "true")
  await expect(form(page).getByLabel("property", { exact: true })).toHaveValue("amount")
  await expect(form(page).getByRole("button", { name: /prop:plan.*Group by/ })).toBeVisible()
})

test("the hand-off refuses a query a definition cannot express", async ({ page }) => {
  const from = JSON.stringify({
    route: "retention",
    from: "2026-07-01",
    to: "2026-08-01",
    filters: [],
  })
  await gotoShell(page, `/saved-metrics/new?from=${encodeURIComponent(from)}`)
  await expect(page.getByTestId("cannot-save")).toContainText("cannot be saved")
})

test("saves a percentile with its quantile, edits it, and runs it by name", async ({ page }) => {
  await gotoShell(page, "/saved-metrics/new")
  await form(page).getByLabel("Name", { exact: true }).fill("web_vital_p75")
  await pickEvent(page, "events", "web_vital")
  await chooseAggregation(page, "aggregation", "Percentile")
  await page.getByLabel("property", { exact: true }).fill("value")
  await expect(form(page).getByTestId("definition-quantile")).toContainText("p75")
  await page.getByRole("button", { name: "Create definition" }).click()
  await expect(page).toHaveURL(/\/saved-metrics\/[0-9a-f-]{36}/)
  await expect(page.getByTestId("definition-summary")).toHaveText("p75 of value over web_vital")

  await gotoShell(page, "/saved-metrics")
  await expect(page.getByTestId("definitions-table")).toContainText("p75 of value over web_vital")
  await page.getByTestId("definitions-table").getByText("web_vital_p75").click()
  await page.getByRole("button", { name: "Edit" }).click()
  await expect(form(page).getByTestId("definition-quantile")).toContainText("p75")
  await chooseAggregation(page, "quantile", "p95")
  await page.getByRole("button", { name: "Save definition" }).click()
  await expect(page.getByTestId("definition-summary")).toHaveText("p95 of value over web_vital")

  const listed = await page.request.get(`${FAKE}/metric-definitions?first=20`, {
    headers: { Authorization: "Bearer ksk_s_spec" },
  })
  const body = (await listed.json()) as { edges: { node: { definition: unknown } }[] }
  expect(body.edges[0]?.node.definition).toMatchObject({
    aggregation: "percentile",
    quantile: 0.95,
  })

  await page.getByRole("button", { name: "Run in explorer" }).click()
  await expect(page).toHaveURL(/metric=web_vital_p75/)
  await expect(page.getByTestId("result-panel").locator("svg.ts-chart").first()).toBeVisible()
})

test("the hand-off keeps a percentile exploration's quantile", async ({ page }) => {
  const from = JSON.stringify({
    route: "custom",
    from: "2026-07-01",
    to: "2026-08-01",
    filters: [],
    events: ["web_vital"],
    aggregation: "percentile",
    property: "value",
    quantile: 0.9,
  })
  await gotoShell(page, `/saved-metrics/new?from=${encodeURIComponent(from)}`)
  await expect(form(page).getByLabel("property", { exact: true })).toHaveValue("value")
  await expect(form(page).getByTestId("definition-quantile")).toContainText("p90")
})
