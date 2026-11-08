import type { Page } from "@playwright/test"

import { expect, gotoShell, resetFake, test } from "../shell/fixtures"

const tabs = (page: Page) => page.getByRole("navigation", { name: "Report tabs" })

const MOBILE = encodeURIComponent(JSON.stringify([{ dimension: "device_class", value: "mobile" }]))

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("is the third tab of the Reports page and keeps the period and filters", async ({ page }) => {
  await gotoShell(page, `/reports?from=2026-10-01&to=2026-10-11&filter=${MOBILE}`)
  await expect(tabs(page).getByRole("link")).toHaveText(["Web", "Marketing", "Health"])
  await tabs(page).getByRole("link", { name: "Health" }).click()
  await expect(page).toHaveURL(/\/reports\/health\?/)
  await expect(page).toHaveURL(/from=2026-10-01/)
  await expect(page).toHaveURL(/to=2026-10-11/)
  await expect(page).toHaveURL(/device_class/)
  await expect(tabs(page).getByRole("link", { name: "Health" })).toHaveAttribute(
    "aria-current",
    "page",
  )
  await expect(page.getByText("Whether the site is broken")).toBeVisible()
  await expect(page.getByTestId("health-tab")).toBeAttached()
})

test("a segment page opened from the Health tab returns to it", async ({ page }) => {
  await gotoShell(
    page,
    "/reports/segment?dimension=route&value=%2Fpricing&tab=health&from=2026-10-01&to=2026-10-11",
  )
  await page.getByRole("link", { name: "Back to Health" }).click()
  await expect(page).toHaveURL(/\/reports\/health\?from=2026-10-01&to=2026-10-11$/)
})
