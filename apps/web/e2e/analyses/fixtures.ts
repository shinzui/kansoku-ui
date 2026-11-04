import type { Page } from "@playwright/test"

import { expect, gotoShell } from "../shell/fixtures"

export { expect, FAKE, gotoShell, resetFake, test } from "../shell/fixtures"

const uuid = () => crypto.randomUUID()

/** A tab of a kind in a fresh browser, through the strip's new-tab menu. */
export async function openKind(page: Page, kind: string, builder: string) {
  await gotoShell(page, `/explore/${uuid()}?tabKind=placeholder&note=`)
  await page.getByRole("button", { name: "New tab" }).click()
  const item = page.getByRole("menuitem", { name: kind })
  await item.click()
  await expect(item).toBeHidden()
  await expect(page.getByTestId(builder)).toBeVisible()
}

export const panel = (page: Page) => page.getByTestId("result-panel")
export const chart = (page: Page) => panel(page).locator("svg.ts-chart").first()

export async function fillFunnelSteps(page: Page, steps: readonly string[]) {
  for (const [index, step] of steps.entries()) {
    await page.getByLabel(`step ${index + 1}`, { exact: true }).fill(step)
  }
}
