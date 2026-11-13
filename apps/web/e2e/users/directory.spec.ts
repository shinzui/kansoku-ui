import { expect, FAKE, gotoShell, resetFake, test } from "../shell/fixtures"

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

test("the table lists 50 identified users, most recently active first", async ({ page }) => {
  await gotoShell(page, "/users")
  const rows = page.getByTestId("users-row")
  await expect(rows).toHaveCount(50)
  await expect(page.getByTestId("users-subtitle")).toContainText("most recently active first")
  await expect(rows.first().getByTestId("users-row-link")).toHaveText(/user-\d{3}/)
  await expect(page.getByTestId("tile-identified").getByTestId("count-value")).toHaveText(/\d/)
  await expect(page.getByTestId("tile-anonymous").getByTestId("count-value")).toHaveText(/\d/)
  await expect(page.getByTestId("tile-identified-share").getByTestId("count-value")).toHaveText(
    /%$/,
  )
  await expect(page.getByTestId("tile-identified").getByTestId("count-caption")).toHaveText(
    "Signed in at least once",
  )
})

test("search narrows the table to matching IDs", async ({ page }) => {
  await gotoShell(page, "/users")
  await expect(page.getByTestId("users-row")).toHaveCount(50)
  await page.getByTestId("users-search").fill("user-01")
  await expect(page).toHaveURL(/q=user-01/)
  const links = page.getByTestId("users-row-link")
  await expect.poll(async () => (await links.allTextContents()).length).toBeLessThanOrEqual(10)
  for (const text of await links.allTextContents()) expect(text).toContain("user-01")
  // The counts are for the whole period and say so once anything narrows the page.
  await expect(page.getByTestId("tile-identified").getByTestId("count-caption")).toHaveText(
    "Whole period, before filters",
  )
})

test("the order select reorders by first activity, and paging moves on", async ({ page }) => {
  await gotoShell(page, "/users")
  const links = page.getByTestId("users-row-link")
  await expect(links).toHaveCount(50)
  const pageText = async () => (await links.allTextContents()).join("|")
  const recent = await pageText()
  await page.getByTestId("users-order").click()
  await page.getByRole("option", { name: "Newest first" }).click()
  await expect(page).toHaveURL(/order=first_seen/)
  await expect(page.getByTestId("users-subtitle")).toContainText("newest first")
  await expect.poll(pageText).not.toBe(recent)
  const newest = await pageText()
  await page.getByRole("button", { name: "Next" }).click()
  await expect(page).toHaveURL(/after=/)
  await expect.poll(pageText).not.toBe(newest)
  await page.getByRole("button", { name: "Previous" }).click()
  await expect.poll(pageText).toBe(newest)
})

test("clicking a trait cell filters every figure on the page", async ({ page }) => {
  await gotoShell(page, "/users")
  const cell = page.getByTestId("trait-cell-plan").first()
  await expect(cell).toBeVisible()
  const plan = (await cell.textContent())?.trim() ?? ""
  await cell.click()
  await expect(page.getByTestId("users-filter-chip")).toHaveText(`Plan: ${plan}`)
  for (const text of await page.getByTestId("trait-cell-plan").allTextContents()) {
    expect(text.trim()).toBe(plan)
  }
})

test("a cohort narrows the table to its members", async ({ page, request }) => {
  const created = await request.post(`${FAKE}/cohorts`, {
    headers: { Authorization: "Bearer ksk_s_fake" },
    data: {
      name: "Recent",
      kind: "behavioural",
      conditions: [{ did: "page_view", withinDays: 7 }],
    },
  })
  expect(created.ok()).toBe(true)
  await gotoShell(page, "/users")
  await expect(page.getByTestId("users-row")).toHaveCount(50)
  await page.getByTestId("users-cohort").click()
  await page.getByRole("option", { name: "Recent" }).click()
  await expect(page).toHaveURL(/cohort=/)
  await expect(page.getByTestId("users-cohort-op")).toContainText("In the cohort")
  await page.getByTestId("users-cohort-op").click()
  await page.getByRole("option", { name: "Not in the cohort" }).click()
  await expect(page).toHaveURL(/cohortOp=not_in/)
  await expect(
    page.getByTestId("users-row").or(page.getByTestId("users-no-match")).first(),
  ).toBeVisible()
})

test("a row opens the user's profile", async ({ page }) => {
  await gotoShell(page, "/users")
  const link = page.getByTestId("users-row-link").first()
  const userId = /user-\d{3}/.exec((await link.textContent()) ?? "")?.[0] ?? ""
  await link.click()
  await expect(page).toHaveURL(new RegExp(`/users/${userId}$`))
  await expect(page.getByTestId("profile-user-id")).toHaveText(userId)
})

test("no match offers to clear the filters", async ({ page }) => {
  await gotoShell(page, "/users?q=nobody-at-all")
  await expect(page.getByTestId("users-no-match")).toBeVisible()
  await page.getByTestId("users-no-match").getByRole("button", { name: "Clear filters" }).click()
  await expect(page.getByTestId("users-row")).toHaveCount(50)
})

test("not set with a value of the same trait is explained, not dropped", async ({ page }) => {
  await gotoShell(page, "/users?traits=plan,plan:pro")
  await expect(page.getByTestId("users-unsupported")).toContainText("plan")
})

for (const theme of ["light", "dark"] as const) {
  test(`the directory reads in the ${theme} theme`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 2400 })
    await page
      .context()
      .addCookies([{ name: "kansoku-ui.theme", value: theme, domain: "localhost", path: "/" }])
    await gotoShell(page, "/users?traits=plan:pro")
    await expect(page.getByTestId("users-row").first()).toBeVisible()
    await expect(page.getByTestId("tile-identified-share").getByTestId("count-value")).toHaveText(
      /%/,
    )
    await page.screenshot({ path: testInfo.outputPath(`users-directory-${theme}.png`) })
  })
}
