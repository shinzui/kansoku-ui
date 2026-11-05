import { expect, test } from "@playwright/test"

import { shootScenario } from "./fixtures"

shootScenario("composed-cohorts")

test("a composed result is an ordinary one to a line, a table, and a CSV", async ({ page }) => {
  await page.goto("/dev/charts?scenario=composed-cohorts")
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  const figure = page.getByTestId("scenario:composed-cohorts")
  await expect(figure.locator("g.ts-chart__line")).toHaveCount(2)
  const legend = figure.getByRole("group", { name: "Series visibility" })
  await expect(legend.getByRole("button", { name: /Power users/ })).toBeVisible()
  await expect(legend.getByRole("button", { name: /Everyone/ })).toBeVisible()
  await expect(figure.getByTestId("scenario-csv-header")).toHaveText("bucket,cohort,value")

  await page.goto("/dev/charts?scenario=composed-cohorts&kind=table")
  await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
  await expect(figure.getByRole("columnheader", { name: "cohort" })).toBeVisible()
  await expect(figure.getByTestId("result-table").getByText("Power users").first()).toBeVisible()
})
