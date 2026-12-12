import { MEIBO_SUBJECTS } from "@kansoku-ui/testing"

import { choose, openMetricTab } from "../explore/fixtures"
import { expect, gotoShell, test } from "../shell/fixtures"

// Finding people by name, with the optional Meibo directory on (ADR-17). See names.spec.ts for
// the servers this project runs.
const NAMED_FAKE = `http://127.0.0.1:${process.env.NAMED_FAKE_PORT ?? "8092"}`
const AUTH = { authorization: "Bearer ksk_s_fake" }

test.beforeEach(async ({ page }) => {
  await page.request.post(`${NAMED_FAKE}/__fake/reset`)
})

test("Users search finds a person by name, marked as matched by name", async ({ page }) => {
  await gotoShell(page, "/users")
  await page.getByTestId("users-search").fill("ada")
  await expect(page).toHaveURL(/q=ada/)
  const row = page.getByTestId("users-row").filter({ hasText: "Ada Lovelace" })
  await expect(row).toHaveCount(1)
  await expect(row.getByTestId("users-row-by-name")).toHaveText("matched by name")
  await expect(page.getByTestId("users-row").filter({ hasText: "Grace Hopper" })).toHaveCount(0)
})

test("Explore's picker sets the user ID filter to a person found by name", async ({ page }) => {
  await openMetricTab(page)
  await page.getByRole("button", { name: /Add filter/ }).click()
  await choose(page, /Filter dimension/, "user ID")
  await page.getByRole("combobox", { name: "Find a user by name" }).fill("ada")
  await page.getByTestId("person-picker-option").filter({ hasText: "Ada Lovelace" }).click()
  await expect(page.getByLabel("Filter value", { exact: true })).toHaveValue(MEIBO_SUBJECTS.ada)
  await expect(page.getByTestId("filter-user-person")).toContainText("Ada Lovelace")
})

test("the static cohort editor adds a person by name", async ({ page }) => {
  const created = await page.request.post(`${NAMED_FAKE}/cohorts`, {
    headers: AUTH,
    data: { name: "Pilots", kind: "static" },
  })
  const { id } = (await created.json()) as { id: string }
  await gotoShell(page, `/cohorts/${id}`)
  await page.getByRole("combobox", { name: "Add a person to the list" }).fill("grace")
  await page.getByTestId("person-picker-option").filter({ hasText: "Grace Hopper" }).click()
  await expect(page.getByLabel("Member IDs")).toHaveValue(MEIBO_SUBJECTS.grace)
  await expect(page.getByTestId("members-draft-people")).toContainText("Grace Hopper")
  await page.getByRole("button", { name: "Upload" }).click()
  await expect(page.getByTestId("cohort-size-headline")).toHaveText("1")
  await expect(page.getByTestId("members-list").getByText("Grace Hopper")).toBeVisible()
})
