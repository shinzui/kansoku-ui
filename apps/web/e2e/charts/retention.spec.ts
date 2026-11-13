import { expect, test } from "@playwright/test"

const SHOTS: [fixture: string, kind: string][] = [
  ["retention", "retention-trend"],
  ["retention.grouped", "retention-curves"],
  ["retention.grouped", "retention-trend"],
  ["retention.grouped", "retention-matrix"],
  ["retention", "retention-matrix"],
  ["retention.weekly", "retention-cohorts"],
  ["retention.weekly", "retention-matrix"],
  ["retention.monthly", "retention-matrix"],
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
      await expect(figure.locator("svg.ts-chart").first()).toBeVisible()
      await expect(figure).toHaveScreenshot(`${fixture}-${kind}-${theme}.png`, {
        maxDiffPixelRatio: 0.01,
        animations: "disabled",
      })
    })
  }
}
