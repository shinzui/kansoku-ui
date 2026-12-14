import type { Page } from "@playwright/test"

import { createCohort, expect, gotoShell, resetFake, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

async function openNew(page: Page) {
  await gotoShell(page, "/cohorts")
  await page.getByRole("button", { name: "New cohort" }).click()
  await expect(page.getByTestId("cohort-form")).toBeVisible()
}

const form = (page: Page) => page.getByTestId("cohort-form")

// This project runs without a Meibo directory (ADR-17): there is no team action.
test("without a directory there is no cohort from a Meibo team", async ({ page }) => {
  await gotoShell(page, "/cohorts")
  await expect(page.getByRole("button", { name: "New cohort" })).toBeVisible()
  await expect(page.getByRole("button", { name: "From Meibo team…" })).toHaveCount(0)
})

test("an empty name shows the field's error", async ({ page }) => {
  await openNew(page)
  await page.getByRole("button", { name: "Create cohort" }).click()
  await expect(form(page).getByTestId("field-error").first()).toContainText("needs a name")
})

test("creates the guide's power_users cohort", async ({ page }) => {
  await openNew(page)
  await form(page).getByLabel("Name", { exact: true }).fill("power_users")
  await page.getByRole("button", { name: "Add condition" }).click()
  await page.getByLabel("Condition 1 event").fill("feature_used")
  await form(page).getByText("Occurrence bounds").first().click()
  await page.getByLabel("Condition 1 at least").fill("3")
  await page.getByLabel("Condition 1 within days").fill("30")
  await page.getByRole("button", { name: "Add condition" }).click()
  const second = page.getByTestId("condition").nth(1)
  await second.getByRole("radio", { name: "Did not" }).click()
  await expect(second).toContainText("negated")
  await page.getByLabel("Condition 2 event").fill("subscription_cancelled")
  await page.getByLabel("Condition 2 within days").fill("90")
  await page.getByRole("button", { name: "Create cohort" }).click()

  await expect(page).toHaveURL(/\/cohorts\/[0-9a-f-]{36}/)
  const summary = page.getByTestId("cohort-summary")
  await expect(summary).toContainText("did feature_used ≥3 in 30d")
  await expect(summary).toContainText("did not subscription_cancelled in 90d")
})

test("add condition stops at four", async ({ page }) => {
  await openNew(page)
  const add = page.getByRole("button", { name: "Add condition" })
  for (let count = 0; count < 4; count += 1) await add.click()
  await expect(add).toBeDisabled()
})

test("editing keeps the kind, and a changed name reaches the list", async ({ page }) => {
  const { id } = await createCohort(page, {
    name: "before",
    kind: "behavioural",
    conditions: [{ did: "page_view", withinDays: 7 }],
  })
  await gotoShell(page, `/cohorts/${id}`)
  await page.getByRole("button", { name: "Edit" }).click()
  await expect(form(page)).toContainText("kind cannot change")
  await form(page).getByLabel("Name", { exact: true }).fill("after")
  await page.getByRole("button", { name: "Save cohort" }).click()
  await expect(page.getByRole("heading", { name: /after/, level: 1 })).toBeVisible()
  await gotoShell(page, "/cohorts")
  await expect(page.getByTestId("cohorts-table").getByRole("link", { name: "after" })).toBeVisible()
})

test("a duplicate name renders kansoku's problem verbatim", async ({ page }) => {
  await createCohort(page, { name: "taken", kind: "static" })
  await openNew(page)
  await form(page).getByLabel("Name", { exact: true }).fill("taken")
  await form(page).getByRole("radio", { name: "Static" }).click()
  await page.getByRole("button", { name: "Create cohort" }).click()
  const problem = form(page).getByTestId("chart-error")
  await expect(problem).toContainText("invalid_cohort")
  await expect(problem).toContainText("already exists")
})

test("a static cohort's list uploads, deduped, and reports the size", async ({ page }) => {
  await openNew(page)
  await form(page).getByLabel("Name", { exact: true }).fill("q3_beta")
  await form(page).getByRole("radio", { name: "Static" }).click()
  await page.getByRole("button", { name: "Create cohort" }).click()
  await expect(page).toHaveURL(/\/cohorts\/[0-9a-f-]{36}/)
  await page.getByLabel("Member IDs").fill("alice\nbob\nalice\n")
  await expect(page.getByTestId("members-summary")).toHaveText("2 unique IDs (1 duplicate removed)")
  await page.getByRole("button", { name: "Upload" }).click()
  await expect(page.getByTestId("cohort-size-headline")).toHaveText("2")
  await expect(page.getByTestId("members-list").getByText("alice")).toBeVisible()
})

test("refuses an over-long ID and too many IDs", async ({ page }) => {
  const { id } = await createCohort(page, { name: "big", kind: "static" })
  await gotoShell(page, `/cohorts/${id}`)
  await page.getByLabel("Member IDs").fill(`ok\n${"x".repeat(1025)}`)
  await expect(page.getByText("see line 2")).toBeVisible()
  await expect(page.getByRole("button", { name: "Upload" })).toBeDisabled()
  const many = Array.from({ length: 50_001 }, (_, index) => `u${index}`).join("\n")
  // Playwright's fill types its text in, which takes minutes at this size; a paste does not.
  await page.getByLabel("Member IDs").evaluate((element, text) => {
    const area = element as HTMLTextAreaElement
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set
    set?.call(area, text)
    area.dispatchEvent(new Event("input", { bubbles: true }))
  }, many)
  await expect(page.getByText("at most 50,000")).toBeVisible()
  await expect(page.getByRole("button", { name: "Upload" })).toBeDisabled()
})
