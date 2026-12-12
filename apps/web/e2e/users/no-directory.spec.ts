import { choose, openMetricTab } from "../explore/fixtures"
import { createCohort } from "../saved/fixtures"
import { expect, gotoShell, resetFake, test } from "../shell/fixtures"

// Without a Meibo directory (ADR-17) no screen offers to find a person by name.
test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("no control finds people by name", async ({ page }) => {
  await gotoShell(page, "/users")
  await page.getByTestId("users-search").fill("ada")
  await expect(page).toHaveURL(/q=ada/)
  await expect(page.getByTestId("users-no-match")).toBeVisible()
  await expect(page.getByTestId("users-row-by-name")).toHaveCount(0)

  await openMetricTab(page)
  await page.getByRole("button", { name: /Add filter/ }).click()
  await choose(page, /Filter dimension/, "user ID")
  await expect(page.getByLabel("Filter value", { exact: true })).toBeVisible()
  await expect(page.getByRole("combobox", { name: "Find a user by name" })).toHaveCount(0)

  const { id } = await createCohort(page, { name: "plain", kind: "static" })
  await gotoShell(page, `/cohorts/${id}`)
  await expect(page.getByLabel("Member IDs")).toBeVisible()
  await expect(page.getByRole("combobox", { name: "Add a person to the list" })).toHaveCount(0)
})
