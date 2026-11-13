import type { Page } from "@playwright/test"

import { expect, FAKE } from "../shell/fixtures"

export { expect, FAKE, gotoShell, resetFake, test } from "../shell/fixtures"

const HEADERS = { Authorization: "Bearer ksk_s_spec", "Content-Type": "application/json" }

export interface SeededAnalysis {
  id: string
  name: string
  description?: string | null
  revision: string
  kind: string
  document: Record<string, unknown>
}

/** kansoku's revisions are JSON integers; the specs compare them as the UI holds them, as text. */
function revisionAsText(analysis: SeededAnalysis): SeededAnalysis {
  return { ...analysis, revision: String(analysis.revision) }
}

/** Seeds a saved analysis through the fake's public API, as a real client would. */
export async function createAnalysis(page: Page, input: unknown): Promise<SeededAnalysis> {
  const response = await page.request.post(`${FAKE}/analyses`, { headers: HEADERS, data: input })
  expect(response.status(), await response.text()).toBe(200)
  return revisionAsText((await response.json()) as SeededAnalysis)
}

/** Reads one analysis back from the fake. */
export async function readAnalysis(page: Page, id: string): Promise<SeededAnalysis | null> {
  const response = await page.request.get(`${FAKE}/analyses/${id}`, { headers: HEADERS })
  return response.status() === 200
    ? revisionAsText((await response.json()) as SeededAnalysis)
    : null
}

/** Every analysis in the fake, newest update first. */
export async function listAnalyses(page: Page): Promise<SeededAnalysis[]> {
  const response = await page.request.get(`${FAKE}/analyses?first=100`, { headers: HEADERS })
  const body = (await response.json()) as { edges: { node: SeededAnalysis }[] }
  return body.edges.map((edge) => revisionAsText(edge.node))
}

/** Replaces an analysis behind the UI's back, as another editor would. */
export async function replaceAnalysis(
  page: Page,
  id: string,
  input: Record<string, unknown>,
  revision: string,
): Promise<SeededAnalysis> {
  const response = await page.request.put(`${FAKE}/analyses/${id}`, {
    headers: HEADERS,
    data: { ...input, revision: Number(revision) },
  })
  expect(response.status(), await response.text()).toBe(200)
  return revisionAsText((await response.json()) as SeededAnalysis)
}

/** Deletes an analysis behind the UI's back. */
export async function deleteAnalysis(page: Page, id: string, revision: string): Promise<void> {
  const response = await page.request.delete(`${FAKE}/analyses/${id}?revision=${revision}`, {
    headers: HEADERS,
  })
  expect(response.status()).toBe(200)
}

/** Makes the fake answer 404 for the whole resource, as a kansoku without IR-19 does. */
export async function withoutAnalyses(page: Page): Promise<void> {
  await page.request.post(`${FAKE}/__fake/absent`, { data: { routes: ["/analyses"] } })
}

export const funnelInput = (name = "Visit to signup", steps = ["page_view", "signup"]) => ({
  name,
  description: "From any page view to a signup",
  kind: "funnel",
  documentVersion: 1,
  document: {
    tab: "funnel",
    range: { preset: "last-30-days" },
    state: { route: "funnel", filters: [], steps },
  },
})

export const trendInput = (name = "Daily active users", route = "users") => ({
  name,
  description: "People active each day",
  kind: "trends",
  documentVersion: 1,
  document: {
    tab: "metric",
    range: { preset: "last-30-days" },
    state: { route, timeGrain: "day", filters: [] },
  },
})

export const retentionInput = (name = "New visitor retention") => ({
  name,
  description: "How many come back",
  kind: "retention",
  documentVersion: 1,
  document: {
    tab: "retention",
    range: { preset: "last-30-days" },
    state: { route: "retention", timeGrain: "day", filters: [], days: [1, 7, 14, 30] },
  },
})
