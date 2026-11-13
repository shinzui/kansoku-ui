import { expect, FAKE, gotoShell, resetFake, test } from "../shell/fixtures"

const AUTH = { Authorization: "Bearer ksk_s_fake" }

function uniqueUsersOf(name: string, event: string) {
  return {
    name,
    eventNames: [event],
    aggregation: "unique_count",
    aggregationProperty: null,
    filters: [],
    groupBy: [],
    timeGrain: null,
  }
}

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

/** A user active on some complete day of the last 30, so every panel has something to draw. */
async function activeUser(request: import("@playwright/test").APIRequestContext): Promise<string> {
  const today = new Date()
  const to = today.toISOString().slice(0, 10)
  const from = new Date(today.getTime() - 30 * 86_400_000).toISOString().slice(0, 10)
  const response = await request.get(`${FAKE}/users?first=20&from=${from}&to=${to}`, {
    headers: AUTH,
  })
  const page = (await response.json()) as {
    edges: { node: { userId: string; firstActivityAt: string } }[]
  }
  // First active before today, so its first day's arrival is readable too.
  const user = page.edges.find((edge) => edge.node.firstActivityAt.slice(0, 10) < to)
  if (!user) throw new Error("the fake has no user active in the last 30 complete days")
  return user.node.userId
}

test("the Activity section draws every panel for one user", async ({ page, request }) => {
  await gotoShell(page, `/users/${await activeUser(request)}`)
  const insights = page.getByTestId("profile-insights")
  await expect(insights.getByTestId("insights-range")).toContainText("Complete UTC days only")
  await expect(insights.getByTestId("insight-events-total").getByTestId("stat-value")).toHaveText(
    /\d/,
  )
  await expect(insights.getByTestId("insight-active-days").getByTestId("stat-value")).toHaveText(
    /\d/,
  )
  await expect(insights.getByTestId("insight-calendar").locator("svg").first()).toBeVisible()
  await expect(
    insights.getByTestId("insight-events").getByTestId("ranked-row").first(),
  ).toBeVisible()
  await expect(insights.getByTestId("insight-arrival").getByTestId("arrival-text")).toContainText(
    "First came from",
  )
  await expect(
    insights.getByTestId("insight-device_class").getByTestId("ranked-row").first(),
  ).toBeVisible()
  await expect(insights.getByTestId("key-events-none")).toBeVisible()
})

test("a dormant user's empty period says so instead of drawing zeros", async ({ page }) => {
  // user-001 last acted months ago in the fake, outside the default 90 days.
  await gotoShell(page, "/users/user-001")
  const insights = page.getByTestId("profile-insights")
  await expect(insights.getByTestId("insight-calendar").getByTestId("insight-empty")).toHaveText(
    "No events in this period.",
  )
  await expect(
    insights.getByTestId("cohorts-inactive").or(insights.getByText("No saved cohorts yet.")),
  ).toBeVisible()
})

test("active days and the event total agree with the history in the period", async ({ page }) => {
  await gotoShell(page, "/users/user-001")
  const insights = page.getByTestId("profile-insights")
  await insights.getByTestId("insights-period").click()
  await page.getByRole("option", { name: "Year to date" }).click()
  const total = insights.getByTestId("insight-events-total").getByTestId("stat-value")
  await expect(total).toHaveText(/\d/)
  const days = insights.getByTestId("insight-active-days").getByTestId("stat-value")
  await expect(days).toHaveText(/\d/)

  const range = (await insights.getByTestId("insights-range").textContent()) ?? ""
  const history = page.getByTestId("history-row")
  await expect(history.first()).toBeVisible()
  // user-001's whole history fits one page; compare it within the section's period.
  const year = new Date().getUTCFullYear()
  const today = new Date().toISOString().slice(0, 10)
  const times = await page
    .getByTestId("history-row")
    .evaluateAll((rows) => rows.map((row) => row.getAttribute("data-occurred") ?? ""))
  expect(range).toContain(String(year))
  const inPeriod = times.filter((at) => at.slice(0, 4) === String(year) && at.slice(0, 10) < today)
  expect(Number(await total.textContent())).toBe(inPeriod.length)
  expect(Number(await days.textContent())).toBe(new Set(inPeriod.map((at) => at.slice(0, 10))).size)
})

test("key events show which ones the user reached", async ({ page, request }) => {
  for (const [role, event] of [
    ["conversion", "payment_completed"],
    ["important", "feature_used"],
  ] as const) {
    const name = `key:${role}:${event}`
    const created = await request.post(`${FAKE}/metric-definitions`, {
      headers: AUTH,
      data: {
        name,
        description: null,
        numerator: uniqueUsersOf(`${name} numerator`, event),
        denominator: uniqueUsersOf(`${name} denominator`, "page_view"),
      },
    })
    expect(created.ok()).toBe(true)
  }
  await gotoShell(page, "/users/user-001")
  const rows = page.getByTestId("key-event-row")
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText("payment_completed")
})

test("cohort membership is read for the saved cohorts", async ({ page, request }) => {
  const userId = await activeUser(request)
  const created = await request.post(`${FAKE}/cohorts`, {
    headers: AUTH,
    data: { name: "Beta list", kind: "static" },
  })
  const { id } = (await created.json()) as { id: string }
  await request.put(`${FAKE}/cohorts/${id}/members`, { headers: AUTH, data: { userIds: [userId] } })
  await request.post(`${FAKE}/cohorts`, { headers: AUTH, data: { name: "Others", kind: "static" } })
  await gotoShell(page, `/users/${userId}`)
  const cohorts = page.getByTestId("insight-cohorts")
  await expect(cohorts.getByTestId("cohorts-in")).toContainText("Beta list")
  await expect(cohorts).toContainText("Not in 1 other cohort")
})

test("Open in Explore opens a tab filtered to the user", async ({ page }) => {
  await gotoShell(page, "/users/user-001")
  await page.getByRole("button", { name: "Open in Explore" }).click()
  await expect(page).toHaveURL(/\/explore\//)
  await expect(page).toHaveURL(/user_id/)
  await expect(page.getByTestId("filter-term").first()).toBeVisible()
})

for (const theme of ["light", "dark"] as const) {
  test(`the Activity section reads in the ${theme} theme`, async ({ page, request }, testInfo) => {
    const userId = await activeUser(request)
    await page.setViewportSize({ width: 1440, height: 2600 })
    await page
      .context()
      .addCookies([{ name: "kansoku-ui.theme", value: theme, domain: "localhost", path: "/" }])
    await gotoShell(page, `/users/${userId}`)
    await expect(page.getByTestId("insight-calendar").locator("svg").first()).toBeVisible()
    await expect(
      page.getByTestId("insight-device_class").getByTestId("ranked-row").first(),
    ).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`users-insights-${theme}.png`) })
  })
}
