import type { Page } from "@playwright/test"

import {
  createAnalysis,
  expect,
  FAKE,
  funnelInput,
  gotoShell,
  listAnalyses,
  replaceAnalysis,
  resetFake,
  test,
  trendInput,
} from "./fixtures"

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

const cards = (page: Page) => page.getByTestId("analysis-card")
const card = (page: Page, name: string) => cards(page).filter({ hasText: name })

async function act(page: Page, name: string, action: string) {
  await card(page, name).getByRole("button", { name: "More actions" }).click()
  const item = page.getByRole("menuitem", { name: action })
  await item.click()
  await expect(item).toBeHidden()
}

test("rename changes the card, keeping the analysis", async ({ page }) => {
  await createAnalysis(page, funnelInput())
  await gotoShell(page, "/insights")
  await act(page, "Visit to signup", "Rename")
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Name").fill("Signup funnel")
  await dialog.getByLabel("Description").fill("Visitors who sign up")
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(dialog).toBeHidden()
  await expect(card(page, "Signup funnel").getByTestId("analysis-description")).toHaveText(
    "Visitors who sign up",
  )
  const [stored] = await listAnalyses(page)
  expect(stored?.revision).toBe("2")
  expect(stored?.document).toEqual(funnelInput().document)
})

test("duplicate adds a copy and delete removes it after confirmation", async ({ page }) => {
  await createAnalysis(page, trendInput())
  await gotoShell(page, "/insights")
  await act(page, "Daily active users", "Duplicate")
  await expect(cards(page)).toHaveCount(2)
  await expect(card(page, "Copy of Daily active users")).toBeVisible()

  await act(page, "Copy of Daily active users", "Delete")
  const confirm = page.getByRole("alertdialog")
  await expect(confirm).toContainText("Delete Copy of Daily active users?")
  await confirm.getByRole("button", { name: "Delete" }).click()
  await expect(cards(page)).toHaveCount(1)
  expect((await listAnalyses(page)).map((analysis) => analysis.name)).toEqual([
    "Daily active users",
  ])
})

test("a rename after someone else's change says so and shows their values", async ({ page }) => {
  const saved = await createAnalysis(page, funnelInput())
  await gotoShell(page, "/insights")
  await expect(cards(page)).toHaveCount(1)
  await replaceAnalysis(page, saved.id, { ...funnelInput("Renamed elsewhere") }, saved.revision)
  await act(page, "Visit to signup", "Rename")
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Name").fill("Mine")
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(dialog.getByTestId("rename-conflict")).toContainText("changed since you opened")
  await expect(dialog.getByLabel("Name")).toHaveValue("Renamed elsewhere")
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(dialog).toBeHidden()
  await expect(card(page, "Renamed elsewhere")).toBeVisible()
})

test("an empty library adds five starter analyses", async ({ page }) => {
  await gotoShell(page, "/insights")
  await page.getByRole("button", { name: "Add starter analyses" }).click()
  await expect(cards(page)).toHaveCount(5)
  await expect(page.getByTestId("insights-empty")).toBeHidden()
  await expect(card(page, "Weekly active users")).toBeVisible()
  await expect(card(page, "New visitor retention").getByTestId("analysis-kind")).toHaveText(
    "Retention",
  )
})

test("a conversion goal adds its funnel to the starters", async ({ page }) => {
  const unique = (name: string, event: string) => ({
    name,
    eventNames: [event],
    aggregation: "unique_count",
    aggregationProperty: null,
    filters: [],
    groupBy: [],
    timeGrain: null,
  })
  await page.request.post(`${FAKE}/metric-definitions`, {
    headers: { Authorization: "Bearer ksk_s_spec" },
    data: {
      name: "key:conversion:signup",
      description: null,
      numerator: unique("key:conversion:signup numerator", "signup"),
      denominator: unique("key:conversion:signup denominator", "page_view"),
    },
  })
  await gotoShell(page, "/insights")
  await page.getByRole("button", { name: "Add starter analyses" }).click()
  await expect(cards(page)).toHaveCount(6)
  await expect(card(page, "Visit to signup").getByTestId("analysis-kind")).toHaveText("Funnel")
})
