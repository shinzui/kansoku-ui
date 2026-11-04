import type { Page } from "@playwright/test"

import { expect, gotoShell } from "../shell/fixtures"

export { expect, FAKE, gotoShell, openTab, resetFake, test } from "../shell/fixtures"

/** Picks an option of a React Aria select by the select's label. */
export async function choose(page: Page, label: string | RegExp, option: string | RegExp) {
  await page.getByTestId("query-panel").getByRole("button", { name: label }).first().click()
  const item = page.getByRole("option", { name: option }).first()
  await item.click()
  await expect(item).toBeHidden()
}

/** A fresh metric tab: the default is page views, last 30 days, by day. */
export async function openMetricTab(page: Page) {
  await gotoShell(page, "/explore")
  await expect(page.getByTestId("query-panel")).toBeVisible()
}

export const chart = (page: Page) =>
  page.locator('[data-testid="result-panel"] svg.ts-chart').first()

/** The value kansoku's search parameters hold, once the URL mirror has caught up. */
export function searchOf(page: Page) {
  return new URL(page.url()).searchParams
}
