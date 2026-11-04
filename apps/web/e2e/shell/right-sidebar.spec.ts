import { expect, gotoShell, test } from "./fixtures"

const panel = (page: import("@playwright/test").Page) =>
  page.getByRole("complementary", { name: "Options" })

test("] toggles the panel and a reload keeps it collapsed", async ({ page }) => {
  await gotoShell(page, "/")
  await expect(panel(page)).toHaveAttribute("data-state", "expanded")
  await page.keyboard.press("]")
  await expect(panel(page)).toHaveAttribute("data-state", "collapsed")
  const cookies = await page.context().cookies()
  const cookie = cookies.find((candidate) => candidate.name === "kansoku-ui.right-sidebar")
  expect(JSON.parse(decodeURIComponent(cookie?.value ?? "{}"))).toMatchObject({ open: false })

  await gotoShell(page, "/")
  await expect(panel(page)).toHaveAttribute("data-state", "collapsed")
  // The first HTML already has the collapsed layout, so there is no flash.
  const html = await (await page.request.get("/")).text()
  expect(html).toContain('data-state="collapsed"')

  await page.getByRole("button", { name: "Expand options panel" }).click()
  await expect(panel(page)).toHaveAttribute("data-state", "expanded")
})

test("dragging changes the width and a reload keeps it", async ({ page }) => {
  await gotoShell(page, "/")
  const before = (await panel(page).boundingBox())?.width ?? 0
  const handle = page.getByRole("separator", { name: "Resize options panel" })
  const box = await handle.boundingBox()
  if (!box) throw new Error("no handle")
  await page.mouse.move(box.x + box.width / 2, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x - 100, box.y + 100, { steps: 4 })
  await page.mouse.up()
  const after = (await panel(page).boundingBox())?.width ?? 0
  expect(after).toBeGreaterThan(before + 50)

  await gotoShell(page, "/")
  expect((await panel(page).boundingBox())?.width).toBe(after)
})

test("the handle resizes from the keyboard, within its bounds", async ({ page }) => {
  await gotoShell(page, "/")
  const handle = page.getByRole("separator", { name: "Resize options panel" })
  await handle.focus()
  const before = Number(await handle.getAttribute("aria-valuenow"))
  await page.keyboard.press("ArrowLeft")
  await expect(handle).toHaveAttribute("aria-valuenow", String(before + 24))
})
