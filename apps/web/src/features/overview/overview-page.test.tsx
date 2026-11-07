import { parseDate } from "@internationalized/date"
import type { MetricResult } from "@kansoku-ui/api"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { metricQuery } from "@/lib/queries"

import { OverviewPage } from "./overview-page"
import { OVERVIEW_PANELS, OVERVIEW_TILES, overviewRange, overviewTileQueries } from "./queries"

vi.mock("@/server/kansoku", () => ({ runMetric: () => new Promise(() => {}) }))
vi.mock("@/lib/connection", () => ({
  useConnection: () => ({ active: { id: "default", name: "Default" } }),
}))
vi.mock("./open-in-explorer", () => ({ useOpenInExplorer: () => () => {} }))
vi.mock("@/shell/right-sidebar", () => ({
  RightSidebarContent: ({ children }: { children: ReactNode }) => children,
}))

afterEach(cleanup)

const today = parseDate("2026-11-04")
const { current, previous } = overviewRange(today)
const bounce = OVERVIEW_TILES.find((tile) => tile.id === "bounce-rate")!
const series = (values: number[]): MetricResult => ({
  metric: "sessions",
  points: values.map((value, i) => ({ bucket: `2026-10-0${i + 1}`, group: {}, value })),
})
const key = (prior = false, denominator = true) =>
  metricQuery(
    "default",
    overviewTileQueries(bounce, prior ? previous : current)[denominator ? 1 : 0]!,
  ).queryKey

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false } },
  })
  for (const period of [current, previous]) {
    for (const query of [
      ...OVERVIEW_TILES.flatMap((tile) => overviewTileQueries(tile, period)),
      ...OVERVIEW_PANELS.map((panel) => panel.query(period)),
    ])
      client.setQueryData(metricQuery("default", query).queryKey, series([]))
  }
  client.setQueryData(key(false, false), series([1, 0.5, 0]))
  client.setQueryData(key(false), series([1, 100, 0]))
  client.setQueryData(key(true, false), series([1, 0, 0]))
  client.setQueryData(key(true), series([1, 3, 0]))
  const show = () =>
    render(
      <QueryClientProvider client={client}>
        <OverviewPage today={today} />
      </QueryClientProvider>,
    )
  return { client, show }
}
const tile = () => within(screen.getByTestId("tile-bounce-rate"))

describe("Overview weighted bounce wiring", () => {
  it("renders weighted headlines and comparison while retaining the daily trend", () => {
    const { show } = setup()
    show()
    expect(tile().getByTestId("stat-value").textContent).toBe("50.5%")
    expect(tile().getByTestId("stat-delta").textContent).toBe("+102.0% vs previous 30 days")
    expect(screen.getByLabelText("Bounce rate trend")).toBeTruthy()
    expect(screen.getByTestId("overview-explanation").textContent).toContain("weighted by sessions")
  })

  it("waits for the current denominator before showing a value", async () => {
    const { client, show } = setup()
    client.removeQueries({ queryKey: key(false), exact: true })
    show()
    expect(tile().queryByTestId("stat-value")).toBeNull()
    expect(
      screen.getByTestId("tile-bounce-rate").querySelector('[data-slot="skeleton"]'),
    ).toBeTruthy()
    await act(async () => {
      client.setQueryData(key(false), series([1, 100, 0]))
    })
    await waitFor(() => expect(tile().getByTestId("stat-value").textContent).toBe("50.5%"))
  })

  it("keeps other tiles visible when the current denominator fails, even with cached data", async () => {
    const { client, show } = setup()
    await client
      .fetchQuery({
        queryKey: key(false),
        staleTime: 0,
        queryFn: () => Promise.reject(new Error("count failed")),
      })
      .catch(() => {})
    show()
    expect(tile().getByTestId("chart-error").textContent).toContain("count failed")
    expect(tile().queryByTestId("stat-value")).toBeNull()
    expect(within(screen.getByTestId("tile-events")).getByTestId("stat-value")).toBeTruthy()
  })

  it.each(["pending", "failed"])(
    "suppresses a %s prior denominator, including stale failed data",
    async (state) => {
      const { client, show } = setup()
      if (state === "pending") client.removeQueries({ queryKey: key(true), exact: true })
      else
        await client
          .fetchQuery({
            queryKey: key(true),
            staleTime: 0,
            queryFn: () => Promise.reject(new Error("prior failed")),
          })
          .catch(() => {})
      show()
      expect(tile().getByTestId("stat-value").textContent).toBe("50.5%")
      expect(tile().queryByTestId("stat-delta")).toBeNull()
    },
  )

  it.each([
    { rates: [1, 0.5, 0], counts: [0, 0, 0], expected: "—" },
    { rates: [], counts: [], expected: "—" },
    { rates: [0, 0, 0], counts: [1, 100, 0], expected: "0.0%" },
  ])("renders $expected for rates $rates and counts $counts", ({ rates, counts, expected }) => {
    const { client, show } = setup()
    client.setQueryData(key(false, false), series(rates))
    client.setQueryData(key(false), series(counts))
    show()
    expect(tile().getByTestId("stat-value").textContent).toBe(expected)
    if (expected === "—") expect(tile().queryByTestId("stat-delta")).toBeNull()
  })

  it("preserves the true-zero prior behavior", () => {
    const { client, show } = setup()
    client.setQueryData(key(true, false), series([0, 0, 0]))
    show()
    expect(tile().getByTestId("stat-delta").textContent).toBe("no prior data")
  })
})
