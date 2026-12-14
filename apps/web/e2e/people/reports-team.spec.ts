import { MEIBO_SUBJECTS } from "@kansoku-ui/testing"
import type { Page } from "@playwright/test"

import { expect, gotoShell, test } from "../shell/fixtures"

// The `people` project, with the fake Meibo directory on (ADR-17). Engineering's linked members
// are Ada and Grace, so Reports narrowed to it counts only their activity.
const NAMED_FAKE = `http://127.0.0.1:${process.env.NAMED_FAKE_PORT ?? "8092"}`
const AUTH = { authorization: "Bearer ksk_s_fake" }

/** The fake kansoku's own count of the team's unique page viewers over Reports' default period. */
async function teamVisitors(page: Page): Promise<string> {
  const today = new Date(new Date().toISOString().slice(0, 10))
  const from = new Date(today.getTime() - 30 * 86_400_000).toISOString().slice(0, 10)
  const to = today.toISOString().slice(0, 10)
  const team = JSON.stringify({
    dimension: "user_id",
    op: "in",
    value: [MEIBO_SUBJECTS.ada, MEIBO_SUBJECTS.grace].toSorted(),
  })
  const response = await page.request.get(
    `${NAMED_FAKE}/metrics/custom?from=${from}&to=${to}&timeGrain=none&events=page_view` +
      `&aggregation=unique_count&filter=${encodeURIComponent(team)}`,
    { headers: AUTH },
  )
  const body = (await response.json()) as { points: { value: number }[] }
  return String(body.points[0]?.value ?? 0)
}

const tileValue = (page: Page, id: string) =>
  page.getByTestId(`report-tile-${id}`).getByTestId("stat-value")

test.beforeEach(async ({ page }) => {
  await page.request.post(`${NAMED_FAKE}/__fake/reset`)
})

test("Reports narrowed to a team shows that team's figures", async ({ page }) => {
  // The team page's figures for the same default period are the reference.
  await gotoShell(page, "/teams/team_00eng")
  const totals = page.getByTestId("team-totals")
  await expect(totals.getByTestId("team-figure-users")).toHaveText("2")
  const teamPageViews = (await totals.getByTestId("team-figure-page-views").textContent()) ?? ""
  expect(teamPageViews).toMatch(/^[1-9]/)

  await gotoShell(page, "/reports")
  await expect(tileValue(page, "page-views")).toBeVisible()
  const everyone = await tileValue(page, "page-views").textContent()

  await page.getByTestId("report-team").click()
  await page.getByRole("option", { name: "Engineering" }).click()
  await expect(page).toHaveURL(/team=team_00eng/)
  await expect(page.getByTestId("report-team-chip")).toHaveText("Team: Engineering")
  await expect(tileValue(page, "visitors")).toHaveText(await teamVisitors(page))
  await expect(tileValue(page, "page-views")).toHaveText(teamPageViews)
  expect(teamPageViews).not.toBe(everyone)
  // Explorer cannot express a team, so its links are gone rather than wrong.
  await expect(page.getByRole("button", { name: /in explorer$/ })).toHaveCount(0)

  // The team survives a tab change: every Reports route takes a user filter, so Health answers too.
  await page
    .getByRole("navigation", { name: "Report tabs" })
    .getByRole("link", { name: "Health" })
    .click()
  await expect(page).toHaveURL(/\/reports\/health.*team=team_00eng/)
  await expect(page.getByTestId("report-team-chip")).toHaveText("Team: Engineering")
  await expect(page.getByTestId("report-tile-errors").getByTestId("stat-value")).toBeVisible()
  await expect(page.getByTestId("team-unavailable")).toHaveCount(0)

  await page.getByRole("button", { name: "Remove Team: Engineering filter" }).click()
  await expect(page).not.toHaveURL(/team=/)
  await expect(page.getByTestId("report-team-chip")).toHaveCount(0)
})

test("a profile's teams link to their team pages", async ({ page }) => {
  await gotoShell(page, `/users/${MEIBO_SUBJECTS.ada}`)
  await page.getByTestId("profile-person-team").filter({ hasText: "Engineering" }).click()
  await expect(page).toHaveURL(/\/teams\/team_00eng/)
  await expect(page.getByTestId("team-name")).toHaveText("Engineering")
})

test("a team the directory does not know says so where each number would be", async ({ page }) => {
  await gotoShell(page, "/reports?team=team_00nobody")
  await expect(page.getByTestId("report-team-chip")).toHaveText("Team: team_00nobody")
  const visitors = page.getByTestId("report-tile-visitors")
  await expect(visitors.getByTestId("team-unavailable")).toContainText("Not available for a team")
  await expect(visitors.getByTestId("stat-value")).toHaveCount(0)
  await expect(page.getByRole("alert")).toHaveCount(0)
})
