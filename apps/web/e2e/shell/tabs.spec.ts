import { expect, gotoPlaceholderTab, gotoShell, openTab, test } from "./fixtures"

const tabs = (page: import("@playwright/test").Page) =>
  page.getByRole("tablist", { name: "Open analyses" }).getByRole("tab")

test("tabs persist across a reload with their state", async ({ page }) => {
  await gotoPlaceholderTab(page)
  await expect(tabs(page)).toHaveCount(1)
  await openTab(page)
  await expect(tabs(page)).toHaveCount(2)
  await page.getByLabel("Note").fill("hello")
  await expect(page).toHaveURL(/tabKind=placeholder/)
  await expect(page).toHaveURL(/note=hello/)
  const stored = await page.evaluate(() => window.localStorage.getItem("kansoku-ui.tabs.v1"))
  expect(JSON.parse(stored ?? "{}").tabs).toHaveLength(2)

  await page.reload()
  await expect(tabs(page)).toHaveCount(2)
  await expect(page.getByLabel("Note")).toHaveValue("hello")
})

test("a copied URL recreates the tab in a fresh context", async ({ page, browser }) => {
  await gotoPlaceholderTab(page)
  await page.getByLabel("Note").fill("shared text")
  await expect(page).toHaveURL(/note=shared/)
  const url = page.url()

  const fresh = await browser.newContext()
  const other = await fresh.newPage()
  await gotoShell(other, url)
  await expect(other.getByLabel("Note")).toHaveValue("shared text")
  await expect(tabs(other)).toHaveCount(1)
  await fresh.close()
})

test("an unknown tab with no state explains itself", async ({ page }) => {
  await gotoShell(page, "/explore/00000000-0000-4000-8000-000000000000")
  await expect(page.getByText("This tab no longer exists.")).toBeVisible()
  await page.getByRole("button", { name: "Open a new tab" }).click()
  await expect(page.getByRole("tablist", { name: "Open analyses" }).getByRole("tab")).toHaveCount(1)
})

test("renames inline, on double click and from the menu", async ({ page }) => {
  await gotoPlaceholderTab(page)
  await tabs(page).first().dblclick()
  await page.getByLabel("Tab title").fill("Renamed")
  await page.keyboard.press("Enter")
  await expect(tabs(page).first()).toContainText("Renamed")

  await page.getByRole("button", { name: "Renamed menu" }).click()
  await page.getByRole("menuitem", { name: "Rename" }).click()
  await page.getByLabel("Tab title").fill("Again")
  await page.keyboard.press("Escape")
  await expect(tabs(page).first()).toContainText("Renamed")
})

test("duplicates a tab, with its state", async ({ page }) => {
  await gotoPlaceholderTab(page)
  await page.getByLabel("Note").fill("copied")
  await page.getByRole("button", { name: "Placeholder menu" }).click()
  await page.getByRole("menuitem", { name: "Duplicate" }).click()
  await expect(tabs(page)).toHaveCount(2)
  await expect(tabs(page).nth(1)).toContainText("Placeholder copy")
  await expect(tabs(page).nth(1)).toHaveAttribute("aria-selected", "true")
  await expect(page.getByLabel("Note")).toHaveValue("copied")
})

test("reorders by dragging", async ({ page }) => {
  await gotoPlaceholderTab(page)
  await openTab(page)
  await tabs(page).nth(1).dblclick()
  await page.getByLabel("Tab title").fill("Second")
  await page.keyboard.press("Enter")
  const first = await tabs(page).first().boundingBox()
  const second = await tabs(page).nth(1).boundingBox()
  if (!first || !second) throw new Error("no tabs")
  await page.mouse.move(second.x + 20, second.y + second.height / 2)
  await page.mouse.down()
  await page.mouse.move(first.x + 2, first.y + first.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect(tabs(page).first()).toContainText("Second")
})

test("closing activates the neighbour, and the last leaves a prompt", async ({ page }) => {
  await gotoPlaceholderTab(page)
  await openTab(page)
  await expect(tabs(page)).toHaveCount(2)
  await page.getByRole("button", { name: "Close Placeholder" }).nth(1).click()
  await expect(tabs(page)).toHaveCount(1)
  await expect(tabs(page).first()).toHaveAttribute("aria-selected", "true")
  await page.getByRole("button", { name: "Close Placeholder" }).click()
  await expect(page.getByTestId("empty-workspace")).toBeVisible()
  await page.getByRole("button", { name: "New tab" }).click()
  await page.getByRole("menuitem", { name: "Placeholder" }).click()
  await expect(page.getByLabel("Note")).toBeVisible()
})

test("splits two tabs side by side, and the panel follows the focused pane", async ({ page }) => {
  await gotoPlaceholderTab(page)
  await page.getByLabel("Note").fill("left")
  await tabs(page).first().dblclick()
  await page.getByLabel("Tab title").fill("Left")
  await page.keyboard.press("Enter")
  await openTab(page)
  await page.getByLabel("Note").fill("right")
  await tabs(page).nth(1).dblclick()
  await page.getByLabel("Tab title").fill("Right")
  await page.keyboard.press("Enter")

  await page.getByRole("button", { name: "Left menu" }).click()
  await page.getByRole("menuitem", { name: "Split with this tab" }).click()
  await expect(page.getByTestId("tab-pane")).toHaveCount(2)
  await expect(page.getByTestId("placeholder-options")).toHaveCount(1)
  await expect(page.getByTestId("placeholder-options")).toHaveText("Options for Right")

  await page.getByRole("region", { name: "Left" }).getByLabel("Note").click()
  await expect(page.getByTestId("placeholder-options")).toHaveText("Options for Left")

  await page.reload()
  await expect(page.getByTestId("tab-pane")).toHaveCount(2)
})

test("the server renders a skeleton and no tab titles", async ({ page }) => {
  await gotoPlaceholderTab(page)
  await page.getByLabel("Note").fill("x")
  const html = await (await page.request.get(page.url())).text()
  expect(html).toContain('data-testid="tabs-skeleton"')
  expect(html).not.toContain('role="tab"')
})
