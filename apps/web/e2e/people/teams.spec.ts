import { MEIBO_SUBJECTS } from "@kansoku-ui/testing"

import { expect, gotoShell, test } from "../shell/fixtures"

// The `people` project runs with the fake Meibo directory on (ADR-17). Engineering nests
// Platform, so its linked members are Ada and Grace; Platform's is Grace. The secret team
// belongs to another organization and is never listed.
const NAMED_FAKE = `http://127.0.0.1:${process.env.NAMED_FAKE_PORT ?? "8092"}`

test.beforeEach(async ({ page }) => {
  await page.request.post(`${NAMED_FAKE}/__fake/reset`)
})

test("Teams lists the organization's teams with their figures", async ({ page }) => {
  await gotoShell(page, "/users")
  await page
    .getByRole("navigation", { name: "Sections" })
    .getByRole("link", { name: "Teams" })
    .click()
  await expect(page).toHaveURL(/\/teams$/)
  await expect(page.getByRole("heading", { name: "Teams", level: 1 })).toBeVisible()
  const rows = page.getByTestId("teams-row")
  await expect(rows).toHaveCount(2)
  await expect(page.getByTestId("teams-table")).not.toContainText("Secret team")
  const engineering = rows.filter({ hasText: "Engineering" })
  await expect(engineering.getByTestId("team-members")).toHaveText("2")
  for (const measure of ["sessions", "page-views", "users"]) {
    await expect(engineering.getByTestId(`team-figure-${measure}`)).toHaveText(/^[1-9][\d,]*$/)
  }
  await expect(engineering.getByTestId("team-figure-users")).toHaveText("2")
  const platform = rows.filter({ hasText: "Platform" })
  await expect(platform.getByTestId("team-figure-users")).toHaveText("1")
  await expect(
    page.getByTestId("teams-comparison").getByRole("img", { name: /Sessions per day by team/ }),
  ).toBeVisible()

  await page.getByTestId("teams-measure").click()
  await page.getByRole("option", { name: "Page views" }).click()
  await expect(page).toHaveURL(/measure=page-views/)
  await expect(
    page.getByTestId("teams-comparison").getByRole("img", { name: /Page views per day by team/ }),
  ).toBeVisible()
})

test("a team's page shows its members and activity", async ({ page }) => {
  await gotoShell(page, "/teams")
  await page
    .getByTestId("teams-row")
    .filter({ hasText: "Engineering" })
    .getByTestId("teams-row-link")
    .click()
  await expect(page).toHaveURL(/\/teams\/team_00eng/)
  await expect(page.getByTestId("team-name")).toHaveText("Engineering")
  await expect(page.getByTestId("team-handle")).toContainText("@engineering")
  await expect(page.getByTestId("team-handle")).toContainText("2 members")

  const members = page.getByTestId("team-member")
  await expect(members).toHaveCount(2)
  await expect(members.filter({ hasText: "Ada Lovelace" })).toHaveCount(1)
  await expect(members.filter({ hasText: "Grace Hopper" })).toHaveCount(1)
  await expect(page.getByTestId("team-members")).not.toContainText(MEIBO_SUBJECTS.outsider)

  await expect(page.getByTestId("team-totals").getByTestId("team-figure-users")).toHaveText("2")
  for (const measure of ["sessions", "page-views", "users"]) {
    await expect(page.getByTestId(`team-daily-${measure}`).getByRole("img")).toBeVisible()
  }
  await expect(page.getByRole("grid", { name: "Page views of the team by page" })).toBeVisible()
  await expect(page.getByRole("grid", { name: "Page views of the team by site" })).toBeVisible()

  await members.filter({ hasText: "Ada Lovelace" }).getByRole("link").click()
  await expect(page).toHaveURL(new RegExp(`/users/${MEIBO_SUBJECTS.ada}`))
})

test("an unknown team says it is not in the directory", async ({ page }) => {
  await gotoShell(page, "/teams/team_00nobody")
  await expect(page.getByTestId("team-header-unavailable")).toHaveText(
    "This team is not in the directory.",
  )
  await expect(page.getByTestId("team-unavailable").first()).toBeVisible()
})
