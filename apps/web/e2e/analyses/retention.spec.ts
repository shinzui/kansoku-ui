import { chart, expect, openKind, panel, test } from "./fixtures"

test.beforeEach(async ({ page }) => {
  await openKind(page, "Retention", "retention-builder")
})

test("draws a matrix, leaving immature offsets undrawn", async ({ page }) => {
  await expect(chart(page)).toBeVisible()
  const cells = panel(page).locator(".ts-chart__rect rect")
  await expect(cells.first()).toBeAttached()
  // Thirty cohorts by five offsets, minus the offsets that have not closed.
  expect(await cells.count()).toBeLessThan(30 * 5)
  expect(await cells.count()).toBeGreaterThan(30)
  await expect(panel(page).getByText("Blank cells are not yet observable.")).toBeVisible()
  await expect(chart(page)).toContainText("%")
})

test("switches to curves and to counts", async ({ page }) => {
  await expect(chart(page)).toBeVisible()
  await page.locator("label", { hasText: "Show percentages" }).click()
  await expect(page).toHaveURL(/percent=false/)
  await expect(chart(page)).not.toContainText("%")
  await page.getByRole("radio", { name: "Curves" }).click()
  await expect(panel(page).locator("g.ts-chart__line").first()).toBeVisible()
  await expect(page).toHaveURL(/kind=retention-curves/)
})

test("offsets add sorted, deduplicate, and reset", async ({ page }) => {
  const add = page.getByLabel("Add offset")
  await add.fill("3")
  await add.press("Enter")
  await expect(page.getByTestId("offsets")).toHaveText(/^1\s*3\s*7\s*14\s*30$/)
  await add.fill("7")
  await add.press("Enter")
  await expect(page.getByTestId("offsets").locator("button")).toHaveCount(5)
  await page.getByRole("button", { name: "Remove offset 3", exact: true }).click()
  await expect(page.getByTestId("offsets").locator("button")).toHaveCount(4)
  await page.getByRole("button", { name: "Reset" }).click()
  await expect(page).toHaveURL(/days=/)
})

test("a range past today is refused before the request", async ({ page }) => {
  await expect(chart(page)).toBeVisible()
  await page.getByLabel("To (exclusive)").fill("2999-01-01")
  await expect(page.getByTestId("query-problems")).toContainText("complete UTC days")
  await expect(page.getByRole("button", { name: "Run" })).toBeDisabled()
})

test("the server's unclosed window renders verbatim when it arrives anyway", async ({
  page,
  context,
}) => {
  // A browser clock ahead of the server's passes the pre-flight; kansoku's answer still explains.
  await context.addInitScript(() => {
    const ahead = 2 * 86_400_000
    const RealDate = Date
    class Ahead extends RealDate {
      constructor(...args: []) {
        super(...args)
        if (args.length === 0) this.setTime(RealDate.now() + ahead)
      }
      static override now() {
        return RealDate.now() + ahead
      }
    }
    globalThis.Date = Ahead as DateConstructor
  })
  await page.reload()
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  await page.getByLabel("To (exclusive)").fill(tomorrow)
  const error = page.getByTestId("chart-error")
  await expect(error).toContainText("unclosed_observation_window", { timeout: 10_000 })
  await expect(error).toContainText("permanent")
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0)
})

test("organizations reveal attribution", async ({ page }) => {
  await expect(page.getByRole("button", { name: /Attribution/ })).toHaveCount(0)
  await page
    .getByRole("radiogroup", { name: "Aggregate" })
    .getByRole("radio", { name: "Organizations" })
    .click()
  await expect(page.getByRole("button", { name: /Attribution/ })).toBeVisible()
  await expect(page).toHaveURL(/aggregate=organizations/)
})
