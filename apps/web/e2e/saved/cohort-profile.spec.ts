import { createCohort, expect, freshFake, gotoShell, test } from "./fixtures"

const FROZEN = new Date("2026-08-05T12:00:00Z")
const member = (name: string) => ({ name, kind: "static" })

test.beforeEach(async ({ page }) => {
  await freshFake(page)
  await page.clock.install({ time: FROZEN })
})

test("a cohort's page shows who its members are", async ({ page }) => {
  const first = await createCohort(page, member("Alpha"))
  await createCohort(page, member("Beta"))
  await createCohort(page, member("Gamma"))
  await gotoShell(page, `/cohorts/${first.id}`)

  const active = page.getByTestId("profile-active")
  await expect(active.locator("svg.ts-chart")).toBeVisible()
  await expect(active.locator("g.ts-chart__line")).toHaveCount(1)
  await expect(page.getByTestId("profile-active-headline")).toContainText("daily average")
  await expect(active).toContainText("Members as of")

  const composition = page.getByTestId("profile-composition")
  await expect(composition.locator(".ts-chart__bar rect").first()).toBeVisible()
  const before = await composition.locator(".ts-chart__bar rect").count()
  await composition.getByRole("button", { name: /Divide by/ }).click()
  await page.getByRole("option", { name: "device_class" }).click()
  await expect(composition).toContainText("by device_class")
  await expect.poll(() => composition.locator(".ts-chart__bar rect").count()).not.toBe(before)

  const overlap = page.getByTestId("profile-overlap")
  await expect(overlap.locator(".ts-chart__bar rect")).toHaveCount(2)
  await expect(overlap.locator("svg.ts-chart")).toContainText("Beta")
  await expect(overlap.locator("svg.ts-chart")).toContainText("Gamma")
  const labels = await overlap
    .locator("svg.ts-chart text")
    .evaluateAll((nodes) =>
      nodes.map((node) => node.textContent ?? "").filter((text) => /^\d+(\.\d+)?%$/.test(text)),
    )
  const shares = labels.map((text) => Number.parseFloat(text))
  expect(shares.filter((share) => share >= 10 && share <= 65).length).toBeGreaterThanOrEqual(2)

  await expect(page.getByTestId("cohort-profile")).toHaveScreenshot("cohort-profile.png", {
    maxDiffPixelRatio: 0.02,
    animations: "disabled",
  })
})

test("the range drives the charts and the members together", async ({ page }) => {
  const first = await createCohort(page, member("Alpha"))
  await gotoShell(page, `/cohorts/${first.id}`)
  const active = page.getByTestId("profile-active")
  await expect(active.locator("svg.ts-chart")).toBeVisible()
  const headline = await page.getByTestId("profile-active-headline").textContent()
  await page.getByTestId("cohort-range").getByLabel("From").fill("2026-07-10")
  await page.getByTestId("cohort-range").getByLabel("To (exclusive)").fill("2026-07-20")
  await expect
    .poll(() => page.getByTestId("profile-active-headline").textContent())
    .not.toBe(headline)
  await expect(active).toContainText("Jul 20, 2026")
  await expect(page.getByTestId("cohort-size-headline")).toHaveText("0")
  await expect(page.getByText("No members in this range.")).toBeVisible()
})

test("a card opens in the explorer, filtered by the cohort", async ({ page }) => {
  const first = await createCohort(page, member("Alpha"))
  await gotoShell(page, `/cohorts/${first.id}`)
  await page.getByTestId("profile-composition").locator("svg.ts-chart").waitFor()
  await page
    .getByTestId("profile-composition")
    .getByRole("button", { name: /in explorer/ })
    .click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/filters=.*cohort/)
  await expect(page.locator('[data-testid="result-panel"] svg.ts-chart').first()).toBeVisible()
})

test("a cohort with nothing to overlap says so", async ({ page }) => {
  const only = await createCohort(page, member("Only"))
  await gotoShell(page, `/cohorts/${only.id}`)
  await expect(page.getByTestId("profile-overlap")).toContainText("no other cohorts")
})
