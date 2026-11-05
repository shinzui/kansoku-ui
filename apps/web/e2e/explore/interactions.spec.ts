import { chart, choose, expect, gotoShell, openMetricTab, searchOf, test } from "./fixtures"

test("brushing narrows the range to day boundaries", async ({ page }) => {
  await openMetricTab(page)
  await expect(chart(page)).toBeVisible()
  const before = { from: searchOf(page).get("from"), to: searchOf(page).get("to") }
  const handle = page.locator('[data-testid="result-panel"] [role="slider"]').first()
  await handle.focus()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("ArrowRight")
  await expect.poll(() => searchOf(page).get("from")).not.toBe(before.from)
  expect(searchOf(page).get("from")).toMatch(/^"?\d{4}-\d{2}-\d{2}"?$/)
  expect(searchOf(page).get("to")).toMatch(/^"?\d{4}-\d{2}-\d{2}"?$/)
})

test("dragging a brush handle narrows the range, and the chart stays hoverable", async ({
  page,
}) => {
  await openMetricTab(page)
  await expect(chart(page)).toBeVisible()
  const before = searchOf(page).get("from")
  const handle = page.locator("[data-chart-brush-handle]").first()
  const box = await handle.boundingBox()
  const plot = await chart(page).boundingBox()
  if (!box || !plot) throw new Error("no brush handle")
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + plot.width / 3, box.y + box.height / 2, { steps: 6 })
  await page.mouse.up()
  await expect.poll(() => searchOf(page).get("from")).not.toBe(before)
  await chart(page).hover({ position: { x: plot.width / 2, y: plot.height / 2 } })
  await expect(page.locator(".ts-chart-tooltip").first()).toBeVisible()
})

test("a legend toggle persists in the tab", async ({ page }) => {
  await openMetricTab(page)
  await choose(page, /Group by/, "source")
  const legend = page.getByRole("group", { name: "Series visibility" })
  await legend.getByRole("button").first().click()
  await expect(page).toHaveURL(/hidden=/)
  await page.reload()
  await expect(
    page.getByRole("group", { name: "Series visibility" }).getByRole("button").first(),
  ).toHaveAttribute("aria-pressed", "false")
})

test("a point opens its sheet, survives a reload, and adds a filter", async ({ page }) => {
  await openMetricTab(page)
  await choose(page, /Group by/, "source")
  // The grouped answer arrives after the debounce; the point below must belong to it.
  await expect(page.getByRole("radio", { name: "Heatmap" })).toBeVisible()
  await page.getByRole("radio", { name: "Column", exact: true }).click()
  await expect(page).toHaveURL(/kind=column/)
  const surface = chart(page)
  await surface.focus()
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Enter")
  await expect(page).toHaveURL(/sheet=point/)
  await expect(page.getByRole("heading", { name: "Point" })).toBeVisible()
  await expect(page.getByTestId("point-source")).toBeVisible()

  await page.reload()
  await expect(page.getByRole("heading", { name: "Point" })).toBeVisible()
  const source = await page.getByTestId("point-source").textContent()
  await page.getByRole("button", { name: "Add as filter" }).click()
  await expect(page).not.toHaveURL(/sheet=/)
  await expect(page).toHaveURL(/filters/)
  await expect(page.getByLabel("Filter value", { exact: true })).toHaveValue(source ?? "")
})

test("compare overlays a dashed second series", async ({ page }) => {
  await openMetricTab(page)
  await expect(chart(page)).toBeVisible()
  // React Aria's switch input sits under its label, which takes the click.
  await page.locator("label", { hasText: "Compare with previous period" }).click()
  await expect(page).toHaveURL(/compare=true/)
  await expect(
    page.locator('[data-testid="result-panel"] path[stroke-dasharray]').first(),
  ).toBeVisible()
  await expect(page.getByText("Dashed: previous period")).toBeVisible()
})

test("a compose value nobody registered is kept and ignored", async ({ page }) => {
  const compose = JSON.stringify({
    by: "cohorts",
    ids: ["00000000-0000-4000-8000-000000000001"],
  })
  await gotoShell(
    page,
    `/explore/00000000-0000-4000-8000-0000000000aa?tabKind=metric&route=events&from=2026-07-01&to=2026-07-31&timeGrain=day&filters=%5B%5D&compose=${encodeURIComponent(compose)}`,
  )
  await expect(chart(page)).toBeVisible()
  await expect(page.locator('[data-testid="result-panel"] g.ts-chart__line')).toHaveCount(1)
  await expect(page).toHaveURL(/compose=/)
  await page.getByRole("radio", { name: "Area", exact: true }).click()
  await expect(page).toHaveURL(/kind=area/)
  await expect(page).toHaveURL(/compose=/)
})
