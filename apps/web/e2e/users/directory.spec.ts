import { expect, gotoShell, resetFake, test } from "../shell/fixtures"

const TRAITS = ["plan", "role", "country", "signup_source", "initial_plan", "company_size"]

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("is a section of the rail, highlighted when open", async ({ page }) => {
  await gotoShell(page, "/")
  await page.getByRole("link", { name: "Users", exact: true }).click()
  await expect(page).toHaveURL(/\/users$/)
  await expect(page.getByRole("heading", { name: "Users", level: 1 })).toBeVisible()
  await expect(page.getByRole("link", { name: "Users", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  )
})

test("the default period shows active users and every trait breakdown", async ({ page }) => {
  await gotoShell(page, "/users")
  await expect(page.getByTestId("users-period")).toContainText("Last 30 days")
  await expect(page.getByTestId("tile-active-users").getByTestId("stat-value")).toHaveText(/\d/)
  for (const trait of TRAITS) {
    await expect(page.getByTestId(`trait-${trait}`).getByTestId("ranked-row").first()).toBeVisible()
  }
  await expect(page.getByTestId("trait-plan")).toContainText("Not set")
})

test("a breakdown value filters the page, and back restores it", async ({ page }) => {
  await gotoShell(page, "/users")
  const value = page.getByTestId("tile-active-users").getByTestId("stat-value")
  await expect(value).toHaveText(/\d/)
  const before = await value.textContent()
  const country = page.getByTestId("trait-country")
  await expect(country.getByTestId("ranked-row").first()).toBeVisible()
  const countryBefore = await country.getByTestId("ranked-row").allTextContents()

  const plan = page.getByTestId("trait-plan")
  await plan.getByTestId("ranked-row").filter({ hasText: "pro" }).click()
  await expect(page).toHaveURL(/traits=plan(%3A|:)pro/)
  await expect(page.getByTestId("users-filter-chip")).toHaveText("Plan: pro")
  await expect(value).not.toHaveText(before ?? "")
  // The plan breakdown still shows every plan, with pro marked.
  await expect(plan.getByTestId("ranked-row")).toHaveCount(4)
  await expect(plan.locator('[data-active="true"]')).toContainText("pro")
  await expect
    .poll(async () => (await country.getByTestId("ranked-row").allTextContents()).join("|"))
    .not.toBe(countryBefore.join("|"))

  await page.goBack()
  await expect(page.getByTestId("users-filter-chip")).toHaveCount(0)
  await expect(value).toHaveText(before ?? "")
})

test("removing a chip clears its filter", async ({ page }) => {
  await gotoShell(page, "/users?traits=plan:pro,country:JP")
  await expect(page.getByTestId("users-filter-chip")).toHaveCount(2)
  await page.getByRole("button", { name: "Remove Country: JP filter" }).click()
  await expect(page.getByTestId("users-filter-chip")).toHaveText("Plan: pro")
  await page.getByRole("button", { name: "Clear filters" }).click()
  await expect(page.getByTestId("users-filter-chip")).toHaveCount(0)
  await expect(page).toHaveURL(/\/users$/)
})

test("changing the period changes the figures", async ({ page }) => {
  await gotoShell(page, "/users")
  const value = page.getByTestId("tile-active-users").getByTestId("stat-value")
  await expect(value).toHaveText(/\d/)
  const before = await value.textContent()
  await page.getByTestId("users-period").click()
  await page.getByRole("option", { name: "Last 7 days" }).click()
  await expect(page).toHaveURL(/from=.*to=/)
  await expect(value).not.toHaveText(before ?? "")
})

test("a malformed link falls back and says so", async ({ page }) => {
  await gotoShell(page, "/users?from=yesterday&to=2026-10-08&traits=email:x")
  await expect(page.getByTestId("users-notice")).toBeVisible()
  await expect(page.getByTestId("users-filter-chip")).toHaveCount(0)
})
