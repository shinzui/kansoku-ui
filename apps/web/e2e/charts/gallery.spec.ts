import { expect, test } from "@playwright/test"

import { shootScenario } from "./fixtures"

test("renders every supported kind over every fixture without console errors", async ({ page }) => {
  test.setTimeout(120_000)
  const errors: string[] = []
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text())
  })
  page.on("pageerror", (error) => errors.push(error.message))

  await page.goto("/dev/charts")
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await expect(page.getByRole("heading", { name: "Chart gallery" })).toBeVisible()
  const figures = page.locator("figure")
  expect(await figures.count()).toBeGreaterThan(100)
  for (const name of ["events:line", "retention:retention-matrix", "paths:flow", "funnel:funnel"]) {
    await expect(page.getByTestId(name).locator("svg.ts-chart")).toBeVisible()
  }
  await expect(page.getByTestId("events:table").getByRole("row").first()).toBeVisible()
  expect(errors).toEqual([])
})

for (const theme of ["light", "dark"]) {
  test(`hovering a chart shows a tooltip and the legend toggles a series in ${theme}`, async ({
    page,
    context,
  }) => {
    await context.addCookies([
      { name: "kansoku-ui.theme", value: theme, domain: "localhost", path: "/" },
    ])
    await page.goto("/dev/charts?fixture=events.grouped&kind=line")
    await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
    const figure = page.getByTestId("events.grouped:line")
    const chart = figure.locator("svg.ts-chart")
    await expect(chart).toBeVisible()
    await chart.hover()
    await expect(page.locator(".ts-chart-tooltip").first()).toBeVisible()
    const lines = figure.locator("g.ts-chart__line")
    const before = await lines
      .locator("path")
      .evaluateAll((paths) => new Set(paths.map((path) => path.getAttribute("stroke"))).size)
    expect(before).toBe(4)
    await figure
      .getByRole("group", { name: "Series visibility" })
      .getByRole("button")
      .first()
      .click()
    await expect
      .poll(() =>
        lines
          .locator("path")
          .evaluateAll((paths) => new Set(paths.map((path) => path.getAttribute("stroke"))).size),
      )
      .toBe(3)
    // The theme bridge resolves: the chart paints with a real colour, in both themes.
    const stroke = await lines
      .locator("path")
      .first()
      .evaluate((path) => getComputedStyle(path).stroke)
    expect(stroke).not.toBe("none")
    expect(stroke).toMatch(/oklch|rgb|color\(/)
  })
}

const SHOTS: [fixture: string, kind: string][] = [
  ["events", "line"],
  ["events", "column"],
  ["events.grouped", "area-stacked"],
  ["events.grouped", "column-normalized"],
  ["events.grouped", "heatmap"],
  ["conversion.grouped", "bar"],
  ["conversion.grouped", "donut"],
  ["funnel", "funnel"],
  ["retention", "retention-matrix"],
  ["retention", "retention-curves"],
  ["paths", "flow"],
  ["experiments-conversion", "variants"],
]

for (const theme of ["light", "dark"]) {
  for (const [fixture, kind] of SHOTS) {
    test(`${fixture} as ${kind} in ${theme}`, async ({ page, context }) => {
      await context.addCookies([
        { name: "kansoku-ui.theme", value: theme, domain: "localhost", path: "/" },
      ])
      await page.setViewportSize({ width: 1000, height: 600 })
      await page.goto(`/dev/charts?fixture=${fixture}&kind=${kind}`)
      await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
      await page.evaluate(() => document.fonts.ready)
      const figure = page.getByTestId(`${fixture}:${kind}`)
      await expect(figure.locator("svg.ts-chart")).toBeVisible()
      await expect(figure).toHaveScreenshot(`${fixture}-${kind}-${theme}.png`, {
        maxDiffPixelRatio: 0.01,
        animations: "disabled",
      })
    })
  }
}

// The Reports page's ranked table: rows, columns by kind, and each row's share bar.
shootScenario("ranked-table-sources", '[data-testid="ranked-row"]')
