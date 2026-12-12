import { MEIBO_SUBJECTS } from "@kansoku-ui/testing"

import { choose, openMetricTab } from "../explore/fixtures"
import { expect, gotoShell, test } from "../shell/fixtures"

// The `people` project: the app runs with the optional Meibo directory on (ADR-17), against a
// fake kansoku whose first users go by the fake directory's subjects. Ada and Grace are members
// of the configured organization; the paused person and the outsider are not, so they stay IDs.
const NAMED_FAKE = `http://127.0.0.1:${process.env.NAMED_FAKE_PORT ?? "8092"}`
const AUTH = { authorization: "Bearer ksk_s_fake" }

test.beforeEach(async ({ page }) => {
  await page.request.post(`${NAMED_FAKE}/__fake/reset`)
})

test("the Users list names directory members and leaves everyone else as an ID", async ({
  page,
}) => {
  await gotoShell(page, "/users")
  const table = page.getByTestId("users-table")
  await expect(table.getByTestId("person-name").first()).toBeVisible()
  await expect(table.getByText("Ada Lovelace")).toBeVisible()
  await expect(table.getByText("Grace Hopper")).toBeVisible()
  await expect(table.getByText(MEIBO_SUBJECTS.outsider)).toBeVisible()
  await expect(table.getByText(MEIBO_SUBJECTS.paused)).toBeVisible()
  await expect(table.getByText(MEIBO_SUBJECTS.ada)).toHaveCount(0)
})

test("a member's profile reads as their page", async ({ page }) => {
  await gotoShell(page, `/users/${MEIBO_SUBJECTS.ada}`)
  await expect(page.getByTestId("profile-breadcrumb")).toHaveText("Ada Lovelace")
  await expect(page.getByTestId("profile-person-name")).toHaveText("Ada Lovelace")
  await expect(page.getByTestId("profile-person-detail")).toContainText("@ada")
  await expect(page.getByTestId("profile-person-team")).toHaveText(["Engineering"])
  await expect(page.getByTestId("profile-person-description")).toHaveText(
    "Writes the analytical engine's programs",
  )
  await expect(page.getByTestId("profile-user-id")).toHaveText(MEIBO_SUBJECTS.ada)
  await expect(
    page.getByRole("grid", { name: "Events of Ada Lovelace", exact: true }),
  ).toBeVisible()
})

test("an ID outside the organization keeps its profile as before", async ({ page }) => {
  await gotoShell(page, `/users/${MEIBO_SUBJECTS.outsider}`)
  await expect(page.getByTestId("profile-breadcrumb")).toHaveText(MEIBO_SUBJECTS.outsider)
  await expect(page.getByTestId("profile-person-name")).toHaveCount(0)
  await expect(page.getByRole("heading", { name: MEIBO_SUBJECTS.outsider })).toBeVisible()
})

test("Explore's user ID filter shows who an ID is", async ({ page }) => {
  await openMetricTab(page)
  await page.getByRole("button", { name: /Add filter/ }).click()
  await choose(page, /Filter dimension/, "user ID")
  await page.getByLabel("Filter value", { exact: true }).fill(MEIBO_SUBJECTS.ada)
  await expect(page.getByTestId("filter-user-person")).toContainText("Ada Lovelace")

  await choose(page, /Filter operator/, "is any of")
  const values = page.getByLabel("Filter values")
  await values.fill(MEIBO_SUBJECTS.grace)
  await values.press("Enter")
  // The single value became the first token; each token is named, its ID kept as the title.
  const tokens = page.getByTestId("filter-tokens")
  await expect(tokens).toContainText("Ada Lovelace")
  await expect(tokens).toContainText("Grace Hopper")
  await expect(tokens.getByTitle(MEIBO_SUBJECTS.grace)).toBeVisible()
})

test("a static cohort's members are named", async ({ page }) => {
  const created = await page.request.post(`${NAMED_FAKE}/cohorts`, {
    headers: AUTH,
    data: { name: "Directory people", kind: "static" },
  })
  expect(created.ok()).toBe(true)
  const { id } = (await created.json()) as { id: string }
  const replaced = await page.request.put(`${NAMED_FAKE}/cohorts/${id}/members`, {
    headers: AUTH,
    data: { userIds: [MEIBO_SUBJECTS.ada, MEIBO_SUBJECTS.grace, "user-001"] },
  })
  expect(replaced.ok()).toBe(true)
  await gotoShell(page, `/cohorts/${id}`)
  const members = page.getByTestId("members-list")
  await expect(members.getByText("Ada Lovelace")).toBeVisible()
  await expect(members.getByText("Grace Hopper")).toBeVisible()
  await expect(members.getByText("user-001")).toBeVisible()
})
