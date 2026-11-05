import { chart } from "../explore/fixtures"
import { createCohort, expect, FAKE, freshFake, gotoShell, test } from "./fixtures"

const HEADERS = { Authorization: "Bearer ksk_s_spec" }
const member = (name: string) => ({ name, kind: "static" })
const TAB = "00000000-0000-4000-8000-0000000000dd"
const FIXED = `/explore/${TAB}?tabKind=metric&route=page-views&from=2026-07-01&to=2026-07-31&timeGrain=day&filters=%5B%5D`

test.beforeEach(async ({ page }) => {
  await freshFake(page)
})

test("compares two cohorts and everyone on one chart", async ({ page }) => {
  await createCohort(page, member("Power users"))
  const trial = await createCohort(page, member("Trial users"))
  await gotoShell(page, FIXED)
  await expect(chart(page)).toBeVisible()

  await page
    .getByRole("button", { name: /Compare/ })
    .first()
    .click()
  await page.getByRole("option", { name: "Cohorts" }).click()
  const control = page.getByTestId("cohort-compare")
  await control.locator("label", { hasText: "Power users" }).click()
  await control.locator("label", { hasText: "Trial users" }).click()

  const legend = page.getByRole("group", { name: "Series visibility" }).getByRole("button")
  await expect(legend).toHaveCount(3)
  for (const name of ["Everyone", "Power users", "Trial users"]) {
    await expect(legend.filter({ hasText: name })).toHaveCount(1)
  }
  await expect(page.getByTestId("cohort-anchor")).toContainText("Cohort membership as of")
  await expect(page.getByTestId("cohort-anchor")).toContainText("2026")
  await expect(page).toHaveURL(/compose=/)
  await expect(page.locator("label", { hasText: "Compare with previous period" })).toHaveAttribute(
    "data-disabled",
    "true",
  )

  await page.reload()
  await expect(chart(page)).toBeVisible()
  await expect(legend).toHaveCount(3)
  await expect(page.getByTestId("result-panel")).toHaveScreenshot("cohort-compare.png", {
    maxDiffPixelRatio: 0.02,
    animations: "disabled",
  })

  // Every series kind draws it, and the table carries the column.
  for (const name of ["Stacked column", "Heatmap"]) {
    await page.getByRole("radio", { name, exact: true }).click()
    await expect(chart(page)).toBeVisible()
  }
  await page.getByRole("radio", { name: "Table", exact: true }).click()
  await expect(
    page.getByTestId("result-table").getByRole("columnheader", { name: "cohort" }),
  ).toBeVisible()

  // A deleted cohort is named as the part that failed, and can be removed.
  await page.request.delete(`${FAKE}/cohorts/${trial.id}`, { headers: HEADERS })
  await page.reload()
  await expect(page.getByTestId("part-failure").first()).toContainText("cohort_not_found")
  await expect(page.getByTestId("part-failure").first()).toContainText("Unknown cohort")
  await page.getByRole("button", { name: /Remove unknown cohort/ }).click()
  await expect(page.getByTestId("part-failure")).toHaveCount(0)
})

test("the series stay below everyone, and clearing the last cohort ends the comparison", async ({
  page,
}) => {
  await createCohort(page, member("Solo"))
  await gotoShell(page, FIXED)
  await expect(chart(page)).toBeVisible()
  await page
    .getByRole("button", { name: /Compare/ })
    .first()
    .click()
  await page.getByRole("option", { name: "Cohorts" }).click()
  const control = page.getByTestId("cohort-compare")
  await control.locator("label", { hasText: "Solo" }).click()
  await expect(page).toHaveURL(/compose=/)
  await expect(
    page.getByRole("group", { name: "Series visibility" }).getByRole("button"),
  ).toHaveCount(2)
  await control.locator("label", { hasText: "Solo" }).click()
  await expect(page).not.toHaveURL(/compose=/)
  await expect(page.getByTestId("cohort-anchor")).toHaveCount(0)
})

test("two groupings leave no room for cohorts", async ({ page }) => {
  await createCohort(page, member("Solo"))
  await gotoShell(page, `${FIXED}&groupBy=%5B%22source%22%2C%22host%22%5D`)
  await expect(chart(page)).toBeVisible()
  await page
    .getByRole("button", { name: /Compare/ })
    .first()
    .click()
  await page.getByRole("option", { name: "Cohorts" }).click()
  await expect(page.getByTestId("cohort-compare-blocked")).toContainText("Remove one grouping")
})

test("a compared point can become a filter on its cohort", async ({ page }) => {
  const solo = await createCohort(page, member("Solo"))
  const compose = JSON.stringify({ by: "cohorts", ids: [solo.id], everyone: false })
  await gotoShell(page, `${FIXED}&kind=column&compose=${encodeURIComponent(compose)}`)
  await expect(chart(page)).toBeVisible()
  await chart(page).focus()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Enter")
  await page.getByRole("button", { name: "Filter to this cohort" }).click()
  await expect(page).not.toHaveURL(/compose=/)
  await expect(page).toHaveURL(/filters=.*cohort/)
})

test("the cohort page opens a comparison", async ({ page }) => {
  const solo = await createCohort(page, member("Solo"))
  await gotoShell(page, `/cohorts/${solo.id}`)
  await page.getByRole("button", { name: "Compare in explorer" }).click()
  await expect(page).toHaveURL(/compose=/)
  await expect(
    page.getByRole("group", { name: "Series visibility" }).getByRole("button"),
  ).toHaveCount(2)
})
