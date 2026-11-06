import { expect, test } from "@playwright/test"

const THEMES = ["light", "dark"] as const

/** One screenshot per theme of a gallery scenario, for reading as well as comparing. */
export function shootScenario(name: string, ready = "svg.ts-chart") {
  for (const theme of THEMES) {
    test(`scenario ${name} in ${theme}`, async ({ page, context }) => {
      await context.addCookies([
        { name: "kansoku-ui.theme", value: theme, domain: "localhost", path: "/" },
      ])
      await page.setViewportSize({ width: 1000, height: 600 })
      await page.goto(`/dev/charts?scenario=${name}`)
      await page.locator("html[data-hydrated]").waitFor({ state: "attached" })
      await page.evaluate(() => document.fonts.ready)
      const figure = page.getByTestId(`scenario:${name}`)
      await expect(figure.locator(ready).first()).toBeVisible()
      await expect(figure).toHaveScreenshot(`${name}-${theme}.png`, {
        maxDiffPixelRatio: 0.01,
        animations: "disabled",
      })
    })
  }
}
