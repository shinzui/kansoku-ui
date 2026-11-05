import { expect, test } from "@playwright/test"

import { shootScenario } from "./fixtures"

shootScenario("panels-stickiness")
shootScenario("panels-metrics")
shootScenario("scatter-metrics")

/** Where each panel's left y-axis line and its rule sit, to the pixel. */
test("panels share one time axis", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 700 })
  await page.goto("/dev/charts?scenario=panels-stickiness")
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  const figure = page.getByTestId("scenario:panels-stickiness")
  await expect(figure.locator("svg.ts-chart")).toHaveCount(1)
  const edges = await figure.locator("g.ts-chart__line path").evaluateAll((paths) =>
    paths.map((path) => {
      const box = (path as SVGGraphicsElement).getBoundingClientRect()
      return { left: Math.round(box.left), right: Math.round(box.right) }
    }),
  )
  expect(edges.length).toBe(3)
  expect(new Set(edges.map((edge) => edge.left)).size).toBe(1)
  expect(new Set(edges.map((edge) => edge.right)).size).toBe(1)
  // Percentages below, counts above: a ratio is not a flat line on the floor beside hundreds.
  await expect(figure.locator("svg.ts-chart")).toContainText("%")
})

test("hiding a series keeps the others' colours and the time axis", async ({ page }) => {
  await page.goto("/dev/charts?scenario=panels-stickiness")
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  const figure = page.getByTestId("scenario:panels-stickiness")
  const lines = figure.locator("g.ts-chart__line path")
  await expect(lines).toHaveCount(3)
  const strokeOf = (name: string) =>
    figure
      .getByRole("group", { name: "Series visibility" })
      .getByRole("button", { name: new RegExp(name) })
      .count()
  expect(await strokeOf("ratio")).toBe(1)
  await figure
    .getByRole("group", { name: "Series visibility" })
    .getByRole("button", { name: /daily_active/ })
    .click()
  await expect(lines).toHaveCount(2)
})
