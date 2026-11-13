import {
  createAnalysis,
  expect,
  funnelInput,
  gotoShell,
  resetFake,
  test,
  withoutAnalyses,
} from "./fixtures"

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

test("/insights/<id> opens the saved funnel as a linked tab, and again focuses it", async ({
  page,
}) => {
  const saved = await createAnalysis(page, funnelInput())
  await gotoShell(page, `/insights/${saved.id}`)
  await expect(page).toHaveURL(/\/explore\/[0-9a-f-]{36}/)
  const tabUrl = page.url()
  const strip = page.getByRole("tablist")
  await expect(strip.getByRole("tab", { name: /Visit to signup/ })).toBeVisible()
  await expect(page.getByLabel("step 1", { exact: true })).toHaveValue("page_view")
  await expect(page.getByLabel("step 2", { exact: true })).toHaveValue("signup")

  await page.goto(`/insights/${saved.id}`)
  await expect(page).toHaveURL(/\/explore\/[0-9a-f-]{36}/)
  expect(page.url().split("?")[0]).toBe(tabUrl.split("?")[0])
  await expect(strip.getByRole("tab", { name: /Visit to signup/ })).toHaveCount(1)
})

test("an unknown analysis says it no longer exists", async ({ page }) => {
  await gotoShell(page, "/insights/00000000-0000-4000-a000-000000000999")
  await expect(page.getByTestId("insight-not-found")).toContainText("no longer exists")
  await expect(page.getByRole("link", { name: "Back to Insights" })).toBeVisible()
})

test("a kansoku without the resource says saved analyses are not available", async ({ page }) => {
  const saved = await createAnalysis(page, funnelInput())
  await withoutAnalyses(page)
  await gotoShell(page, `/insights/${saved.id}`)
  await expect(page.getByTestId("insight-unavailable")).toContainText("not available")
})

test("a document from a newer kansoku-ui is explained, not opened", async ({ page }) => {
  const saved = await createAnalysis(page, { ...funnelInput(), documentVersion: 99 })
  await gotoShell(page, `/insights/${saved.id}`)
  await expect(page.getByTestId("insight-unreadable")).toContainText("newer kansoku-ui")
  await expect(page.getByTestId("insight-unreadable")).toContainText("99")
})
