import { chart, expect, openKind, panel, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await openKind(page, "Paths", "paths-builder")
})

test("event mode needs an anchor", async ({ page }) => {
  await expect(page.getByTestId("query-problems")).toContainText("start or an end event")
  await expect(page.getByRole("button", { name: "Run" })).toBeDisabled()
})

test("draws a flow with its terminal nodes", async ({ page }) => {
  await page.getByLabel("Anchor event").fill("signup_completed")
  await expect(chart(page)).toBeVisible()
  await expect(chart(page)).toContainText("signup_completed")
  await expect(chart(page)).toContainText("(other)")
  await expect(chart(page)).toContainText("(end)")
  await expect(page).toHaveURL(/start=signup_completed/)
})

test("the direction moves the anchor between start and end", async ({ page }) => {
  await page.getByLabel("Anchor event").fill("payment_completed")
  await expect(page).toHaveURL(/start=payment_completed/)
  await page.getByRole("radio", { name: "Before the anchor" }).click()
  await expect(page).toHaveURL(/end=payment_completed/)
  await expect(page).not.toHaveURL(/start=/)
  await expect(chart(page)).toContainText("payment_completed")
})

test("page mode takes a route anchor or entry pages", async ({ page }) => {
  await page.getByRole("radio", { name: "Pages" }).click()
  await expect(page).toHaveURL(/by=route/)
  await expect(page.getByRole("switch", { name: "Entry pages (no anchor)" })).toBeChecked()
  await expect(chart(page)).toBeVisible()
  await page.locator("label", { hasText: "Entry pages (no anchor)" }).click()
  await page.getByLabel("Anchor page").fill("pricing")
  await expect(page.getByTestId("query-problems")).toContainText("begin with /")
  await page.getByLabel("Anchor page").fill("/pricing")
  await expect(page.getByTestId("query-problems")).toHaveCount(0)
  await expect(chart(page)).toContainText("/pricing")
})

test("steps and top are bounded", async ({ page }) => {
  await page.getByLabel("Anchor event").fill("signup_completed")
  await page.getByRole("spinbutton", { name: "Steps", exact: true }).fill("11")
  await expect(page.getByTestId("query-problems")).toContainText("1 to 10 steps")
  await page.getByRole("spinbutton", { name: "Steps", exact: true }).fill("3")
  await page.getByRole("spinbutton", { name: "Top", exact: true }).fill("21")
  await expect(page.getByTestId("query-problems")).toContainText("top 1 to 20")
})

test("the table lists step, from, to, and users", async ({ page }) => {
  await page.getByLabel("Anchor event").fill("signup_completed")
  await expect(chart(page)).toBeVisible()
  await page.getByRole("radio", { name: "Table", exact: true }).click()
  const table = panel(page).getByTestId("result-table")
  await expect(table.getByRole("columnheader", { name: "from" })).toBeVisible()
  await expect(table.getByRole("columnheader", { name: "to", exact: true })).toBeVisible()
})
