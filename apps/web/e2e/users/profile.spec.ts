import { expect, FAKE, gotoShell, resetFake, test } from "../shell/fixtures"

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("a cohort member opens the member's profile", async ({ page, request }) => {
  const created = await request.post(`${FAKE}/cohorts`, {
    headers: { Authorization: "Bearer ksk_s_fake" },
    data: {
      name: "Viewers",
      kind: "behavioural",
      conditions: [{ did: "page_view", withinDays: 30 }],
    },
  })
  const { id } = (await created.json()) as { id: string }
  await gotoShell(page, `/cohorts/${id}`)
  const member = page.getByTestId("member-link").first()
  await expect(member).toHaveText("user-001")
  await member.click()
  await expect(page).toHaveURL(/\/users\/user-001$/)
  await expect(page.getByTestId("profile-user-id")).toHaveText("user-001")
})

test("the profile shows the header, traits, identity and organisation", async ({ page }) => {
  await gotoShell(page, "/users/user-001")
  await expect(page.getByTestId("profile-activity")).toContainText(/Identified user · \d+ events/)
  await expect(page.getByTestId("card-traits").getByTestId("trait-row").first()).toBeVisible()
  await expect(page.getByTestId("card-traits")).toContainText(/set (\d|just)/)
  await expect(page.getByTestId("identity-evidence")).toContainText("Linked by")
  await expect(page.getByTestId("card-identity")).toContainText("It is not authentication.")
  await expect(page.getByRole("link", { name: "Users" }).first()).toBeVisible()
})

test("a set-once trait and a user without activity read as such", async ({ page }) => {
  await gotoShell(page, "/users/user-004")
  await expect(page.getByTestId("card-traits")).toContainText("set once")
  await gotoShell(page, "/users/user-080")
  await expect(page.getByTestId("profile-activity")).toContainText("no activity yet")
  await expect(page.getByTestId("identity-first-seen")).toHaveText("No activity yet")
})

test("an unknown user has a not-found state", async ({ page }) => {
  await gotoShell(page, "/users/nobody")
  await expect(page.getByTestId("profile-not-found")).toContainText("No identified user ‘nobody’")
  await page.getByRole("link", { name: "Back to users" }).click()
  await expect(page).toHaveURL(/\/users$/)
})

test("the history pages newest first with session dividers", async ({ page }) => {
  await gotoShell(page, "/users/user-001")
  const rows = page.getByTestId("history-row")
  await expect(rows.first()).toBeVisible()
  await expect(page.getByTestId("history-session").first()).toContainText("Session · started")
  await expect(page.getByTestId("history-summary")).toContainText(
    /Showing \d+ of \d+ retained events/,
  )
  const top = await rows.first().textContent()
  const next = page.getByTestId("card-history").getByRole("button", { name: "Next" })
  if (await next.isEnabled()) {
    await next.click()
    await expect(page).toHaveURL(/after=/)
    await expect.poll(() => rows.first().textContent()).not.toBe(top)
    await page.getByTestId("card-history").getByRole("button", { name: "Previous" }).click()
    await expect(rows.first()).toHaveText(top ?? "")
  }
})

test("the history filters by event name and period", async ({ page }) => {
  await gotoShell(page, "/users/user-001?events=page_view")
  const rows = page.getByTestId("history-row")
  await expect(rows.first()).toBeVisible()
  for (const name of await rows.evaluateAll((all) => all.map((row) => row.dataset.event))) {
    expect(name).toBe("page_view")
  }
  await expect(page.getByTestId("history-events-filter")).toContainText("page_view")
  await page.getByTestId("history-period").click()
  await page.getByRole("option", { name: "Last 7 days" }).click()
  await expect(page).toHaveURL(/period=7d/)
  await expect(rows.first().or(page.getByTestId("history-empty"))).toBeVisible()
})

test("the event filter picks names from the catalog", async ({ page }) => {
  await gotoShell(page, "/users/user-001")
  await page.getByTestId("history-events-filter").click()
  await page.getByRole("button", { name: "feature_used" }).click()
  await expect(page).toHaveURL(/events=feature_used/)
  await page.keyboard.press("Escape")
  const rows = page.getByTestId("history-row")
  await expect(rows.first()).toHaveAttribute("data-event", "feature_used")
})

for (const theme of ["light", "dark"] as const) {
  test(`the profile reads in the ${theme} theme`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1440, height: 2400 })
    await page
      .context()
      .addCookies([{ name: "kansoku-ui.theme", value: theme, domain: "localhost", path: "/" }])
    await gotoShell(page, "/users/user-001")
    await expect(page.getByTestId("history-row").first()).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`users-profile-${theme}.png`) })
  })
}
