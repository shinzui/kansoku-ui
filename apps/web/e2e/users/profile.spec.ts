import type { Page } from "@playwright/test"

import { expect, FAKE, gotoShell, resetFake, test } from "../shell/fixtures"

interface SiteList {
  sites: { host: string; count: number }[]
  /** Events without a site, from the note below the list. */
  unsited: number
}

/** Opens the Site control and reads its list once it has loaded. */
async function openSites(page: Page): Promise<SiteList> {
  await page.getByTestId("history-sites-filter").click()
  const dialog = page.getByTestId("history-sites")
  await expect(
    dialog.getByTestId("history-site").first().or(dialog.getByText("No events on a site")),
  ).toBeVisible()
  const sites = await dialog
    .getByTestId("history-site")
    .evaluateAll((all) =>
      all.map((row) => ({ host: row.dataset.host ?? "", count: Number(row.dataset.count) })),
    )
  const note = dialog.getByTestId("history-sites-unsited")
  const unsited = (await note.count()) > 0 ? Number(await note.getAttribute("data-count")) : 0
  return { sites, unsited }
}

/** The M in "Showing N of M retained events". */
async function summaryTotal(page: Page): Promise<number> {
  const text = (await page.getByTestId("history-summary").textContent()) ?? ""
  const match = /of ([\d,]+) retained events/.exec(text)
  expect(match, text).not.toBeNull()
  return Number(match?.[1]?.replaceAll(",", ""))
}

/** Walks Next to the end of the history, counting rows, then Previous back to the first page. */
async function walkHistory(page: Page): Promise<number> {
  const rows = page.getByTestId("history-row")
  const card = page.getByTestId("card-history")
  await expect(rows.first()).toBeVisible()
  const first = await rows.first().getAttribute("data-event-id")
  let total = await rows.count()
  let pages = 1
  const next = card.getByRole("button", { name: "Next" })
  while (await next.isEnabled()) {
    const top = await rows.first().getAttribute("data-event-id")
    await next.click()
    await expect.poll(() => rows.first().getAttribute("data-event-id")).not.toBe(top)
    total += await rows.count()
    pages += 1
  }
  for (let back = 1; back < pages; back += 1) {
    const top = await rows.first().getAttribute("data-event-id")
    await card.getByRole("button", { name: "Previous" }).click()
    await expect.poll(() => rows.first().getAttribute("data-event-id")).not.toBe(top)
  }
  await expect(rows.first()).toHaveAttribute("data-event-id", first ?? "")
  return total
}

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

test("the site control lists the user's sites and the summary totals them", async ({ page }) => {
  await gotoShell(page, "/users/user-003")
  await expect(page.getByTestId("history-sites-filter")).toHaveText("Site: All sites")
  const list = await openSites(page)
  expect(list.sites.map((site) => site.host).toSorted()).toEqual([
    "app.example.com",
    "docs.example.com",
    "www.example.com",
  ])
  expect(list.unsited).toBeGreaterThan(0)
  await expect(page.getByTestId("history-sites-unsited")).toContainText(
    "without a site (server events) can't be filtered by site",
  )
  await expect(
    page
      .getByTestId("history-sites")
      .getByText(/Last seen/)
      .first(),
  ).toBeVisible()
  const sum = list.sites.reduce((total, site) => total + site.count, 0) + list.unsited
  expect(await summaryTotal(page)).toBe(sum)
})

test("ticking a site filters, links and pages the history by that site", async ({ page }) => {
  await gotoShell(page, "/users/user-003")
  const { sites } = await openSites(page)
  const app = sites.find((site) => site.host === "app.example.com")
  expect(app?.count).toBeGreaterThan(0)
  await page.locator('[data-testid="history-site"][data-host="app.example.com"]').click()
  await expect(page).toHaveURL(/sites=app\.example\.com/)
  await expect(
    page.locator('[data-testid="history-site"][data-host="app.example.com"]'),
  ).toHaveAttribute("aria-pressed", "true")
  await page.keyboard.press("Escape")
  await expect(page.getByTestId("history-sites-filter")).toHaveText("Site: app.example.com")
  const rows = page.getByTestId("history-row")
  await expect(page.getByTestId("history-summary")).toHaveText(
    new RegExp(`^Showing \\d+ of ${app?.count} retained events, filtered by 1 site$`),
  )
  // The Page cell (the third) titles each row's page as host and path.
  const pages = await rows.evaluateAll((all) =>
    all.map((row) => row.children[2]?.querySelector("[title]")?.getAttribute("title") ?? "—"),
  )
  expect(pages.length).toBe(await rows.count())
  for (const title of pages) expect(title).toMatch(/^app\.example\.com\//)

  // A small first page, so walking Next crosses a page boundary under the filter.
  await gotoShell(page, "/users/user-003?sites=app.example.com&first=1")
  await expect(page.getByTestId("history-sites-filter")).toHaveText("Site: app.example.com")
  expect(await walkHistory(page)).toBe(app?.count)
})

test("the site list follows the event and period filters", async ({ page }) => {
  await gotoShell(page, "/users/user-003?events=page_view")
  const views = await openSites(page)
  expect(views.unsited).toBe(0)
  const viewTotal = views.sites.reduce((total, site) => total + site.count, 0)
  expect(await summaryTotal(page)).toBe(viewTotal)
  await page.keyboard.press("Escape")
  await gotoShell(page, "/users/user-003")
  const all = await openSites(page)
  for (const site of views.sites) {
    expect(site.count).toBeLessThanOrEqual(
      all.sites.find((entry) => entry.host === site.host)?.count ?? -1,
    )
  }
  expect(all.unsited).toBeGreaterThan(0)
  await page.keyboard.press("Escape")
  await page.getByTestId("history-period").click()
  await page.getByRole("option", { name: "Last 7 days" }).click()
  await expect(page).toHaveURL(/period=7d/)
  const recent = await openSites(page)
  const recentTotal = recent.sites.reduce((total, site) => total + site.count, 0) + recent.unsited
  await expect.poll(() => summaryTotal(page)).toBe(recentTotal)
  expect(recentTotal).toBeLessThanOrEqual(
    all.sites.reduce((total, site) => total + site.count, 0) + all.unsited,
  )
})

test("a site link keeps only canonical hosts", async ({ page }) => {
  await gotoShell(page, "/users/user-003?sites=App.Example.com,app.example.com")
  await expect(page.getByTestId("history-sites-filter")).toHaveText("Site: app.example.com")
  await expect(page.getByTestId("history-summary")).toContainText("filtered by 1 site")
  await expect(page.getByTestId("history-row").first()).toBeVisible()
})

test("without kansoku's site list the history still renders, unfiltered", async ({ page }) => {
  await page.request.post(`${FAKE}/__fake/absent`, {
    data: { routes: ["/users/user-003/hosts"] },
  })
  await gotoShell(page, "/users/user-003?sites=app.example.com")
  await expect(page.getByTestId("history-sites-filter")).toBeDisabled()
  await expect(page.getByTestId("history-sites-unavailable")).toHaveAttribute(
    "title",
    "Filtering by site needs a newer kansoku",
  )
  const rows = page.getByTestId("history-row")
  await expect(rows.first()).toBeVisible()
  await expect(page.getByTestId("history-summary")).toHaveText(
    /^Showing \d+ of \d+ retained events$/,
  )
  const events = await rows.evaluateAll((all) => all.map((row) => row.dataset.event))
  expect(events).toContain("identify")
})

for (const theme of ["light", "dark"] as const) {
  test(`the site control reads in the ${theme} theme`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await page
      .context()
      .addCookies([{ name: "kansoku-ui.theme", value: theme, domain: "localhost", path: "/" }])
    await gotoShell(page, "/users/user-003?sites=docs.example.com")
    await openSites(page)
    await expect(
      page.locator('[data-testid="history-site"][data-host="docs.example.com"]'),
    ).toHaveAttribute("aria-pressed", "true")
    // The popover fades in; finish it so the screenshot shows the settled colours.
    await expect(page.locator("[data-entering]")).toHaveCount(0)
    await page.screenshot({
      path: testInfo.outputPath(`users-site-filter-${theme}.png`),
      animations: "disabled",
    })
  })
}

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
