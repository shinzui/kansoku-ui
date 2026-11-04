import type { Page } from "@playwright/test"

import { FAKE, resetFake } from "../shell/fixtures"

export { expect, FAKE, gotoShell, resetFake, test } from "../shell/fixtures"

const HEADERS = { Authorization: "Bearer ksk_s_spec", "Content-Type": "application/json" }

/** Seeds through the fake's public API, as a real client would. */
export async function createCohort(page: Page, definition: unknown): Promise<{ id: string }> {
  const response = await page.request.post(`${FAKE}/cohorts`, {
    headers: HEADERS,
    data: definition,
  })
  return (await response.json()) as { id: string }
}

export async function createDefinition(page: Page, definition: unknown): Promise<{ id: string }> {
  const response = await page.request.post(`${FAKE}/metric-definitions`, {
    headers: HEADERS,
    data: definition,
  })
  return (await response.json()) as { id: string }
}

export const freshFake = resetFake
