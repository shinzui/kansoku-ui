import { createCohort, createDefinition, expect, gotoShell, resetFake, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

const STATIC = (name: string) => ({ name, kind: "static" })
const BEHAVIOURAL = {
  name: "power_users",
  kind: "behavioural",
  conditions: [{ did: "feature_used", atLeast: 3, withinDays: 30 }],
}

test("lists cohorts with kinds and sizes, and pages with the cursor in the URL", async ({
  page,
}) => {
  for (const definition of [BEHAVIOURAL, STATIC("a"), STATIC("b")]) {
    await createCohort(page, definition)
  }
  await gotoShell(page, "/cohorts")
  const table = page.getByTestId("cohorts-table")
  await expect(table.getByRole("row")).toHaveCount(4)
  await expect(table.getByText("behavioural")).toBeVisible()
  await expect(table.getByText("did feature_used ≥3 in 30d")).toBeVisible()
  await expect(table.getByTestId("cohort-size").first()).toBeVisible()

  await gotoShell(page, "/cohorts?first=2")
  await expect(table.getByRole("row")).toHaveCount(3)
  await page.getByRole("button", { name: "Next" }).click()
  await expect(page).toHaveURL(/after=/)
  await expect(table.getByRole("row")).toHaveCount(2)
  await page.getByRole("button", { name: "Previous" }).click()
  await expect(page).toHaveURL(/before=/)
  await expect(table.getByRole("row")).toHaveCount(3)
})

test("an empty connection says so", async ({ page }) => {
  await gotoShell(page, "/cohorts")
  await expect(page.getByTestId("cohorts-empty")).toBeVisible()
})

test("the detail shows the definition, size, and members, and re-fetches for a range", async ({
  page,
}) => {
  const { id } = await createCohort(page, BEHAVIOURAL)
  await gotoShell(page, `/cohorts/${id}`)
  await expect(page.getByTestId("cohort-summary")).toContainText("did feature_used")
  const headline = page.getByTestId("cohort-size-headline")
  await expect(headline).toHaveText(/\d/)
  await expect(page.getByTestId("members-list").getByRole("listitem").first()).toBeVisible()
  const before = await headline.textContent()
  await page.getByLabel("From").fill("2026-01-01")
  await page.getByLabel("To (exclusive)").fill("2026-02-01")
  await expect.poll(() => headline.textContent()).not.toBe(before)
})

test("deleting names dependent definitions, then returns to the list", async ({ page }) => {
  const { id } = await createCohort(page, STATIC("doomed"))
  await createCohort(page, STATIC("kept"))
  await createDefinition(page, {
    name: "beta_events",
    eventNames: ["page_view"],
    aggregation: "count",
    filters: [`cohort:eq:${id}`],
    groupBy: [],
  })
  await gotoShell(page, `/cohorts/${id}`)
  await page.getByRole("button", { name: "Delete", exact: true }).click()
  await expect(page.getByRole("alertdialog")).toContainText("cohort_not_found")
  await expect(page.getByTestId("dependent-definitions")).toContainText("beta_events")
  await page.getByRole("button", { name: "Delete cohort" }).click()
  await expect(page).toHaveURL(/\/cohorts$/)
  await expect(page.getByTestId("cohorts-table").getByRole("row")).toHaveCount(2)
})

test("a missing cohort renders kansoku's problem", async ({ page }) => {
  await gotoShell(page, "/cohorts/00000000-0000-4000-8000-000000000000")
  await expect(page.getByTestId("chart-error")).toContainText("cohort_not_found")
})
