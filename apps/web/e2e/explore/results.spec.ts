import { readFile } from "node:fs/promises"

import { chart, choose, expect, FAKE, openMetricTab, test } from "./fixtures"

test("switches through every supported kind of a grouped result", async ({ page }) => {
  await openMetricTab(page)
  await choose(page, /Group by/, "source")
  const kinds = page.getByRole("radiogroup", { name: "Chart kind" }).getByRole("radio")
  // The grouped kinds appear with the grouped answer, after the debounce.
  await expect(page.getByRole("radio", { name: "Heatmap" })).toBeVisible()
  const names = await kinds.allTextContents()
  for (const name of names) {
    await page.getByRole("radio", { name, exact: true }).click()
    await expect(page.getByRole("radio", { name, exact: true })).toBeChecked()
    await expect(
      page
        .locator('[data-testid="result-panel"]')
        .locator("svg.ts-chart, [data-testid=result-table]")
        .first(),
    ).toBeVisible()
  }
  await expect(page).toHaveURL(/kind=table/)
})

test("the table sorts and the CSV has one row per point", async ({ page }) => {
  await openMetricTab(page)
  await page.getByRole("radio", { name: "Table", exact: true }).click()
  const table = page.getByTestId("result-table")
  await expect(table).toBeVisible()
  await table.getByRole("columnheader", { name: "Value" }).click()
  await expect(table.getByRole("columnheader", { name: /Value/ })).toHaveAttribute(
    "aria-sort",
    "ascending",
  )
  const rows = await table.getByRole("row").count()

  const download = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download" }).click()
  await page.getByRole("menuitem", { name: "Download CSV" }).click()
  const file = await (await download).path()
  const csv = await readFile(file, "utf8")
  expect(csv.trim().split("\r\n")).toHaveLength(rows)
})

test("SVG and PNG download from a drawn chart", async ({ page }) => {
  await openMetricTab(page)
  await expect(chart(page)).toBeVisible()
  for (const [item, extension, signature] of [
    ["Download SVG", ".svg", "<svg"],
    ["Download PNG", ".png", "PNG"],
  ] as const) {
    const download = page.waitForEvent("download")
    await page.getByRole("button", { name: "Download" }).click()
    await page.getByRole("menuitem", { name: item }).click()
    const saved = await download
    expect(saved.suggestedFilename()).toContain(extension)
    const body = await readFile(await saved.path(), "latin1")
    expect(body.slice(0, 2000)).toContain(signature)
  }
})

test("open in new tab and duplicate carry the state", async ({ page }) => {
  await openMetricTab(page)
  await choose(page, /Group by/, "source")
  await expect(page).toHaveURL(/groupBy/)
  const tabs = page.getByRole("tablist", { name: "Open analyses" }).getByRole("tab")
  await page.getByRole("button", { name: "More actions" }).click()
  await page.getByRole("menuitem", { name: "Duplicate" }).click()
  await expect(tabs).toHaveCount(2)
  await expect(page).toHaveURL(/groupBy/)
  await page.getByRole("button", { name: "More actions" }).click()
  await page.getByRole("menuitem", { name: "Open in new tab" }).click()
  await expect(tabs).toHaveCount(3)
  await expect(page).toHaveURL(/groupBy/)
})

test("save as metric definition hands the query to the new-definition page", async ({ page }) => {
  await openMetricTab(page)
  await expect(chart(page)).toBeVisible()
  await page.getByRole("button", { name: "More actions" }).click()
  await page.getByRole("menuitem", { name: "Save as metric definition" }).click()
  await expect(page).toHaveURL(/\/saved-metrics\/new\?from=/)
  expect(new URL(page.url()).searchParams.get("from")).toContain("page-views")
})

test("an invalid range sends nothing and explains itself", async ({ page }) => {
  await openMetricTab(page)
  await expect(chart(page)).toBeVisible()
  await page.getByLabel("From").fill("2024-01-01")
  await page.getByLabel("To (exclusive)").fill("2026-01-01")
  await expect(page.getByTestId("query-problems")).toContainText("at most 366 days")
  await expect(page.getByTestId("query-blocked")).toBeVisible()
  await expect(page.getByRole("button", { name: "Run" })).toBeDisabled()
  const sent = await page
    .waitForRequest((request) => request.url().includes("_serverFn"), { timeout: 1200 })
    .catch(() => null)
  expect(sent).toBeNull()
})

test("kansoku's limit error renders its code, detail, and hint, without a retry", async ({
  page,
  request,
}) => {
  await request.post(`${FAKE}/__fake/reset`)
  await openMetricTab(page)
  await choose(page, /Group by/, "route")
  await page.getByLabel("From").fill("2025-01-01")
  await page.getByLabel("To (exclusive)").fill("2026-01-01")
  await choose(page, /Time grain/, "Hour")
  const error = page.getByTestId("chart-error")
  await expect(error).toContainText("metric_result_too_large", { timeout: 10_000 })
  await expect(error).toContainText("10000 metric points")
  await expect(error).toContainText("Widen the time grain")
  await expect(error).toContainText("permanent")
  await expect(page.getByRole("button", { name: "Retry" })).toHaveCount(0)
})
