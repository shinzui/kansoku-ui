import { expect, gotoPlaceholderTab, gotoShell, openTab, test } from "./fixtures"

const tabs = (page: import("@playwright/test").Page) =>
  page.getByRole("tablist", { name: "Open analyses" }).getByRole("tab")

test("? opens the shortcuts dialog", async ({ page }) => {
  await gotoShell(page, "/")
  await page.keyboard.press("?")
  await expect(page.getByRole("heading", { name: "Keyboard shortcuts" })).toBeVisible()
})

test("Alt+T opens a tab and Alt+W closes it, down to a prompt", async ({ page }) => {
  await gotoPlaceholderTab(page)
  await expect(tabs(page)).toHaveCount(1)
  await page.keyboard.press("Alt+KeyT")
  await expect(tabs(page)).toHaveCount(2)
  await page.keyboard.press("Alt+KeyW")
  await expect(tabs(page)).toHaveCount(1)
  await page.keyboard.press("Alt+KeyW")
  await expect(page.getByTestId("empty-workspace")).toBeVisible()
})

test("Alt+digit switches tabs", async ({ page }) => {
  await gotoPlaceholderTab(page)
  await openTab(page)
  await expect(tabs(page).nth(1)).toHaveAttribute("aria-selected", "true")
  await page.keyboard.press("Alt+Digit1")
  await expect(tabs(page).first()).toHaveAttribute("aria-selected", "true")
})

test("typing ] into a field does not toggle the panel", async ({ page }) => {
  await gotoPlaceholderTab(page)
  const panel = page.getByRole("complementary", { name: "Options" })
  await page.getByLabel("Note").pressSequentially("a]b")
  await expect(page.getByLabel("Note")).toHaveValue("a]b")
  await expect(panel).toHaveAttribute("data-state", "expanded")
  await page
    .getByRole("heading", { name: "Explore", includeHidden: true })
    .evaluate((el) => (el as HTMLElement).blur())
  await page.locator("body").click({ position: { x: 300, y: 500 } })
  await page.keyboard.press("]")
  await expect(panel).toHaveAttribute("data-state", "collapsed")
})
