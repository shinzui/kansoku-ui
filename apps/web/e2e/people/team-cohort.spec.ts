import { expect, gotoShell, test } from "../shell/fixtures"

// The `people` project, with the fake Meibo directory on (ADR-17). Engineering's members with an
// analytics ID are Ada and Grace, so its cohort snapshot has two members.
const NAMED_FAKE = `http://127.0.0.1:${process.env.NAMED_FAKE_PORT ?? "8092"}`

test.beforeEach(async ({ page }) => {
  await page.request.post(`${NAMED_FAKE}/__fake/reset`)
})

test("a team is copied into a static cohort and refreshed from its page", async ({ page }) => {
  await gotoShell(page, "/cohorts")
  await page.getByRole("button", { name: "From Meibo team…" }).click()
  const dialog = page.getByRole("alertdialog")
  await expect(dialog).toContainText("snapshot of the team's members")
  await expect(dialog.getByRole("button", { name: "Copy team" })).toBeDisabled()
  await dialog.getByTestId("team-cohort-team").click()
  await page.getByRole("option", { name: "Engineering" }).click()
  await expect(dialog.getByTestId("team-cohort-name")).toContainText("Meibo team: engineering")
  await dialog.getByRole("button", { name: "Copy team" }).click()

  await expect(page).toHaveURL(/\/cohorts\/[^/]+$/)
  await expect(
    page.getByRole("heading", { name: /Meibo team: engineering/, level: 1 }),
  ).toBeVisible()
  await expect(page.getByText("Created Meibo team: engineering: 2 members")).toBeVisible()

  await page.getByRole("button", { name: "Refresh from Meibo team" }).click()
  await expect(page.getByRole("alertdialog")).toContainText("Refresh from Engineering?")
  await page.getByRole("button", { name: "Refresh cohort" }).click()
  await expect(page.getByText(/Refreshed Meibo team: engineering: 2 members as of/)).toBeVisible()

  // The refresh replaced the members of the same cohort rather than making another.
  await gotoShell(page, "/cohorts")
  const row = page.getByRole("row").filter({ hasText: "Meibo team: engineering" })
  await expect(row).toHaveCount(1)
  await expect(row.getByTestId("cohort-size")).toHaveText("2")
})
