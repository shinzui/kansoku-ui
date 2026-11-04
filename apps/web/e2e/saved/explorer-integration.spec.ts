import { createCohort, expect, FAKE, gotoShell, resetFake, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

const panel = (page: import("@playwright/test").Page) => page.getByTestId("query-panel")

test("a cohort created here reaches the explorer's pickers without a reload", async ({ page }) => {
  await gotoShell(page, "/cohorts")
  await page.getByRole("button", { name: "New cohort" }).click()
  const form = page.getByTestId("cohort-form")
  await form.getByLabel("Name", { exact: true }).fill("beta")
  await form.getByRole("radio", { name: "Static" }).click()
  await page.getByRole("button", { name: "Create cohort" }).click()
  await expect(page).toHaveURL(/\/cohorts\/[0-9a-f-]{36}/)
  const id = page.url().split("/").at(-1)?.split("?")[0] ?? ""

  await page.getByRole("link", { name: "Explore" }).click()
  await expect(panel(page)).toBeVisible()
  await panel(page)
    .getByRole("button", { name: /Group by/ })
    .first()
    .click()
  await expect(page.getByRole("option", { name: "beta" })).toBeVisible()
  await page.keyboard.press("Escape")

  await panel(page)
    .getByRole("button", { name: /Add filter/ })
    .click()
  await panel(page)
    .getByRole("button", { name: /Filter dimension/ })
    .click()
  await page.getByRole("option", { name: "cohort", exact: true }).click()
  await panel(page)
    .getByRole("button", { name: /Cohort$/ })
    .click()
  await page.getByRole("option", { name: "beta" }).click()

  // The request to the fake carries the cohort; the fake only logs paths, so read the URL's filter.
  await expect(page).toHaveURL(new RegExp(`filters=.*${id}`))
  await panel(page).getByRole("button", { name: "About this cohort" }).click()
  await expect(page.getByRole("dialog")).toContainText("beta")
  await expect(page.getByRole("dialog")).toContainText("An uploaded list")
})

test("use in explorer filters by the cohort", async ({ page }) => {
  const { id } = await createCohort(page, { name: "beta", kind: "static" })
  await gotoShell(page, `/cohorts/${id}`)
  await page.getByRole("button", { name: "Use in explorer" }).click()
  await expect(page).toHaveURL(new RegExp(`filters=.*${id}`))
  await expect(page.getByTestId("result-panel").locator("svg.ts-chart").first()).toBeVisible()
  const log = (await (await page.request.get(`${FAKE}/__fake/requests`)).json()) as {
    path: string
  }[]
  expect(log.some((entry) => entry.path === "/metrics/page-views")).toBe(true)
})
