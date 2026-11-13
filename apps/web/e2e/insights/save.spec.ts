import type { Page } from "@playwright/test"

import { fillFunnelSteps, openKind } from "../analyses/fixtures"
import {
  createAnalysis,
  deleteAnalysis,
  expect,
  funnelInput,
  gotoShell,
  listAnalyses,
  readAnalysis,
  replaceAnalysis,
  resetFake,
  test,
  withoutAnalyses,
} from "./fixtures"

test.beforeEach(async ({ page }) => {
  await resetFake(page)
})

const activeTab = (page: Page) => page.getByRole("tablist").getByRole("tab", { selected: true })

async function saveAs(page: Page, name: string, range?: RegExp) {
  await page.getByTestId("save-analysis").click()
  const dialog = page.getByRole("dialog")
  await dialog.getByLabel("Name").fill(name)
  if (range) await dialog.getByRole("radio", { name: range }).click()
  await dialog.getByRole("button", { name: "Save" }).click()
  await expect(dialog).toBeHidden()
}

test.describe("saving a new analysis", () => {
  test("a funnel saves with a relative range, links, and stays linked after a reload", async ({
    page,
  }) => {
    await openKind(page, "Funnel", "funnel-builder")
    await fillFunnelSteps(page, ["page_view", "signup"])
    await saveAs(page, "Visit to signup")
    await expect(page.getByTestId("saved-indicator")).toBeVisible()
    await expect(activeTab(page)).toContainText("Visit to signup")
    const [stored] = await listAnalyses(page)
    expect(stored?.kind).toBe("funnel")
    expect(stored?.document).toMatchObject({
      tab: "funnel",
      range: { preset: "last-30-days" },
      state: { steps: ["page_view", "signup"] },
    })
    await page.reload()
    await expect(page.getByTestId("saved-indicator")).toBeVisible()
  })

  test("a trend and a retention analysis save too, and fixed dates are kept", async ({ page }) => {
    await gotoShell(page, "/explore")
    await expect(page.getByTestId("query-panel")).toBeVisible()
    await saveAs(page, "Page views")
    await expect(page.getByTestId("saved-indicator")).toBeVisible()

    await openKind(page, "Retention", "retention-builder")
    await saveAs(page, "Fixed retention", /Fixed dates/)
    await expect(page.getByTestId("saved-indicator")).toBeVisible()
    const stored = await listAnalyses(page)
    expect(stored.map((analysis) => analysis.kind)).toEqual(["retention", "trends"])
    expect(stored[0]?.document.range).toMatchObject({
      from: expect.any(String),
      to: expect.any(String),
    })
    expect(stored[1]?.document.range).toEqual({ preset: "last-30-days" })
  })
})

test.describe("a linked tab", () => {
  test("saves changes with its revision and reverts to the saved version", async ({ page }) => {
    const saved = await createAnalysis(page, funnelInput())
    await gotoShell(page, `/insights/${saved.id}`)
    await expect(page.getByTestId("saved-indicator")).toBeVisible()
    await page.getByLabel("step 2", { exact: true }).fill("purchase")
    await expect(page.getByTestId("save-changes")).toBeVisible()

    await page.getByRole("button", { name: "Save options" }).click()
    await page.getByRole("menuitem", { name: "Revert to saved" }).click()
    await expect(page.getByLabel("step 2", { exact: true })).toHaveValue("signup")
    await expect(page.getByTestId("saved-indicator")).toBeVisible()

    await page.getByLabel("step 2", { exact: true }).fill("purchase")
    await page.getByTestId("save-changes").click()
    await expect(page.getByTestId("saved-indicator")).toBeVisible()
    const stored = await readAnalysis(page, saved.id)
    expect(stored?.revision).toBe("2")
    expect(stored?.name).toBe("Visit to signup")
    expect(stored?.document).toMatchObject({ state: { steps: ["page_view", "purchase"] } })
  })

  test("a range moved to another preset asks which range to keep", async ({ page }) => {
    const saved = await createAnalysis(page, funnelInput())
    await gotoShell(page, `/insights/${saved.id}`)
    await expect(page.getByTestId("saved-indicator")).toBeVisible()
    await page
      .getByRole("radiogroup", { name: "Range preset" })
      .getByRole("radio", { name: "Last 7 days" })
      .click()
    await page.getByTestId("save-changes").click()
    const dialog = page.getByRole("dialog")
    await expect(dialog.getByRole("radio", { name: /Fixed dates/ })).toBeVisible()
    await dialog.getByRole("radio", { name: "Keep relative: Last 7 days" }).click()
    await dialog.getByRole("button", { name: "Save" }).click()
    await expect(page.getByTestId("saved-indicator")).toBeVisible()
    const stored = await readAnalysis(page, saved.id)
    expect(stored?.document).toMatchObject({ range: { preset: "last-7-days" } })
    expect(stored?.description).toBe(funnelInput().description)
  })

  test("a conflict is the analyst's choice, and Overwrite stores the tab's version", async ({
    page,
  }) => {
    const saved = await createAnalysis(page, funnelInput())
    await gotoShell(page, `/insights/${saved.id}`)
    await expect(page.getByTestId("saved-indicator")).toBeVisible()
    await replaceAnalysis(page, saved.id, funnelInput("Visit to signup", ["page_view", "x"]), "1")
    await page.getByLabel("step 2", { exact: true }).fill("purchase")
    await page.getByTestId("save-changes").click()
    const conflict = page.getByRole("alertdialog")
    await expect(conflict).toContainText("was changed by someone else")
    await conflict.getByRole("button", { name: "Overwrite" }).click()
    await expect(page.getByTestId("saved-indicator")).toBeVisible()
    const stored = await readAnalysis(page, saved.id)
    expect(stored?.revision).toBe("3")
    expect(stored?.document).toMatchObject({ state: { steps: ["page_view", "purchase"] } })
  })

  test("a deleted analysis can be saved as a new one, which the tab then links to", async ({
    page,
  }) => {
    const saved = await createAnalysis(page, funnelInput())
    await gotoShell(page, `/insights/${saved.id}`)
    await expect(page.getByTestId("saved-indicator")).toBeVisible()
    await deleteAnalysis(page, saved.id, "1")
    await page.getByLabel("step 2", { exact: true }).fill("purchase")
    await page.getByTestId("save-changes").click()
    const deleted = page.getByRole("alertdialog")
    await expect(deleted).toContainText("was deleted")
    await deleted.getByRole("button", { name: "Save as new" }).click()
    const dialog = page.getByRole("dialog")
    await dialog.getByLabel("Name").fill("Visit to purchase")
    await dialog.getByRole("button", { name: "Save" }).click()
    await expect(page.getByTestId("saved-indicator")).toBeVisible()
    const stored = await listAnalyses(page)
    expect(stored.map((analysis) => analysis.name)).toEqual(["Visit to purchase"])
  })

  test("a kansoku without the resource disables Save and says why", async ({ page }) => {
    await withoutAnalyses(page)
    await openKind(page, "Funnel", "funnel-builder")
    const unavailable = page.getByTestId("save-unavailable")
    await expect(unavailable.getByRole("button", { name: "Save" })).toBeDisabled()
    await expect(unavailable).toContainText("This kansoku cannot save analyses.")
  })
})
