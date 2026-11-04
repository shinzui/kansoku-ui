import { expect, gotoShell, test } from "./fixtures"

test("the about sheet opens from the footer and lives in the URL", async ({ page }) => {
  await gotoShell(page, "/")
  await page.getByTestId("version").click()
  await expect(page).toHaveURL(/[?&]sheet=about%3Aapp/)
  await expect(page.getByRole("heading", { name: "About kansoku" })).toBeVisible()

  await gotoShell(page, "/?sheet=about%3Aapp")
  await expect(page.getByRole("heading", { name: "About kansoku" })).toBeVisible()

  await page.keyboard.press("Escape")
  await expect(page.getByRole("heading", { name: "About kansoku" })).toBeHidden()
  await expect(page).not.toHaveURL(/sheet=/)
})

test("leaving the section drops the sheet", async ({ page }) => {
  await gotoShell(page, "/cohorts?sheet=about%3Aapp")
  await expect(page.getByRole("heading", { name: "About kansoku" })).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(page).not.toHaveURL(/sheet=/)

  await gotoShell(page, "/cohorts?sheet=about%3Aapp")
  await page.evaluate(() => {
    window.history.pushState({}, "", "/settings?sheet=about%3Aapp")
    window.dispatchEvent(new PopStateEvent("popstate"))
  })
  await expect(page).toHaveURL(/\/settings/)
  await expect(page).not.toHaveURL(/sheet=/)
  await expect(page.getByRole("heading", { name: "About kansoku" })).toBeHidden()
})

test("rail links omit the sheet", async ({ page }) => {
  await gotoShell(page, "/?sheet=about%3Aapp")
  const href = await page
    .getByRole("link", { name: "Cohorts", includeHidden: true })
    .getAttribute("href")
  expect(href).toBe("/cohorts")
})

test("an unregistered kind explains itself", async ({ page }) => {
  await gotoShell(page, "/?sheet=nonsense%3Ax")
  await expect(page.getByText("No inspector registered for nonsense.")).toBeVisible()
})

test("the width handle resizes and persists", async ({ page }) => {
  await gotoShell(page, "/?sheet=about%3Aapp")
  const handle = page.getByRole("separator", { name: "Resize inspector" })
  await handle.focus()
  const before = Number(await handle.getAttribute("aria-valuenow"))
  await page.keyboard.press("ArrowLeft")
  await expect(handle).toHaveAttribute("aria-valuenow", String(before + 24))
  const cookies = await page.context().cookies()
  expect(cookies.find((cookie) => cookie.name === "kansoku-ui.sheet-width")?.value).toBe(
    String(before + 24),
  )
  await gotoShell(page, "/?sheet=about%3Aapp")
  await expect(page.getByRole("separator", { name: "Resize inspector" })).toHaveAttribute(
    "aria-valuenow",
    String(before + 24),
  )
})
