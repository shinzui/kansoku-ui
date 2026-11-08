import { parseDate } from "@internationalized/date"
import {
  createKansokuClient,
  fromSearch,
  metricQuerySearchSchema,
  type MetricQuerySearch,
  todayUtc,
} from "@kansoku-ui/api"
import { createFakeHandler } from "@kansoku-ui/testing"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { metricQuery } from "@/lib/queries"

import { HealthTab } from "../health-tab"
import { figureQueries, resolveReport } from "../report-context"
import { ReportsLayout } from "../reports-layout"
import type { ReportSearch } from "../search"
import { ERROR_FIGURES, NOT_BOT } from "./errors"
import { answerDiagnostics, diagnostics, type DiagnosticEvent } from "./partial-period.fixtures"
import { HEALTH_FIGURES, prefetchHealth } from "./prefetch"

const boundary = vi.hoisted(() => ({ runMetric: vi.fn(), path: "/reports/health" }))
vi.mock("@/server/kansoku", () => ({ runMetric: boundary.runMetric }))
vi.mock("@/lib/connection", () => ({
  useConnection: () => ({ active: { id: "default", name: "Default" } }),
}))
vi.mock("@/features/overview/open-in-explorer", () => ({ useOpenInExplorer: () => () => {} }))
vi.mock("@/shell/right-sidebar", () => ({
  RightSidebarContent: ({ children }: { children: ReactNode }) => children,
}))
vi.mock("@tanstack/react-router", async (original) => ({
  ...(await original<typeof import("@tanstack/react-router")>()),
  useLocation: ({ select }: { select: (location: { pathname: string }) => unknown }) =>
    select({ pathname: boundary.path }),
  useNavigate: () => () => {},
  useRouter: () => ({ buildLocation: () => ({ href: "/reports/segment" }) }),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))

let events: DiagnosticEvent[]
let calls: MetricQuerySearch[]
const clients: QueryClient[] = []
beforeEach(() => {
  events = diagnostics()
  calls = []
  boundary.path = "/reports/health"
  boundary.runMetric.mockImplementation(async ({ data }: { data: { query: unknown } }) => {
    const search = metricQuerySearchSchema.parse(data.query)
    calls.push(search)
    return { ok: true, data: answerDiagnostics(fromSearch(search), events) }
  })
})
afterEach(() => {
  cleanup()
  clients.splice(0).forEach((client) => client.clear())
  vi.useRealTimers()
})

const today = parseDate("2026-11-08")
const selection = { from: "2026-11-08", to: "2026-11-09" }
const tile = (id: string) => within(screen.getByTestId(`report-tile-${id}`))
async function setup(search: ReportSearch = selection, day = today, seedPrior = false) {
  const report = resolveReport(search, day, "include-today")
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, retryOnMount: false } },
  })
  clients.push(client)
  if (seedPrior)
    for (const figure of HEALTH_FIGURES)
      for (const query of figureQueries(figure, report.previous, report)) {
        client.setQueryData(metricQuery("default", query).queryKey, {
          metric: "cached-prior",
          points: [{ bucket: query.from.toString(), group: {}, value: 99 }],
        })
      }
  await prefetchHealth(client, "default", report)
  const prefetched = calls.length
  render(
    <QueryClientProvider client={client}>
      <ReportsLayout today={day} search={search}>
        <HealthTab />
      </ReportsLayout>
    </QueryClientProvider>,
  )
  await waitFor(() =>
    expect(
      screen.queryByTestId("health-no-vitals") || screen.queryByTestId("breakdown-slowest-pages"),
    ).toBeTruthy(),
  )
  return { client, report, prefetched }
}

describe("partial Health prefetch and rendering", () => {
  it("renders today's human diagnostics with empty history, reuses prefetch, and ignores cached comparisons", async () => {
    const { prefetched } = await setup(selection, today, true)
    expect(tile("errors").getByTestId("stat-value").textContent).toBe("3")
    expect(tile("people-affected").getByTestId("stat-value").textContent).toBe("2")
    expect(tile("sessions-with-error").getByTestId("stat-value").textContent).toBe("66.7%")
    expect(tile("vital-lcp").getByTestId("stat-value").textContent).toBe("2.00s")
    expect(screen.getByTestId("report-range").textContent).toContain("In progress")
    expect(screen.getAllByTestId("report-partial-note")[0]!.textContent).toContain(
      "2026-11-09 at 00:00 UTC",
    )
    expect(screen.getByTestId("report-range").textContent).not.toContain(" vs ")
    expect(screen.queryAllByTestId("stat-delta")).toHaveLength(0)
    await waitFor(() =>
      expect(screen.getByTestId("health-errors-subtitle").textContent).toBe(
        "3 errors in this period",
      ),
    )
    expect(calls.length).toBeGreaterThan(prefetched) // Current breakdowns and sample check load separately.
    expect(calls.every((call) => call.from === selection.from && call.to === selection.to)).toBe(
      true,
    )
    const keys = calls.map((call) => JSON.stringify(call))
    expect(new Set(keys).size).toBe(keys.length) // The renderer did not request prefetched tiles again.
    const rows = within(screen.getByTestId("breakdown-slowest-pages"))
    await waitFor(() => expect(rows.getByText("/five")).toBeTruthy())
    expect(rows.queryByText("/four")).toBeNull()
    expect(rows.queryByText("/bot")).toBeNull()
  })

  it("bot-only data is empty so far, without waiting for any previous answer", async () => {
    events = events.filter((event) => event.dimensions.is_bot)
    await setup()
    await waitFor(() =>
      expect(screen.getByTestId("health-no-errors").textContent).toContain(
        "No errors reported so far in this period",
      ),
    )
    expect(screen.getByTestId("health-no-errors").textContent).toContain("clientErrors: true")
    await waitFor(() =>
      expect(screen.getByTestId("health-no-vitals").textContent).toContain(
        "No web-vital samples so far",
      ),
    )
    expect(screen.queryByTestId("health-clear")).toBeNull()
    expect(calls.every((call) => call.from === selection.from && call.to === selection.to)).toBe(
      true,
    )
    // Make the fixture sensitive to a missing bot predicate.
    const query = ERROR_FIGURES[0]!.queries(
      resolveReport(selection, today, "include-today").current,
      [],
      "day",
    )[0]!
    expect(answerDiagnostics({ ...query, filters: [] }, events).points[0]!.value).toBe(10)
    expect(answerDiagnostics({ ...query, filters: [NOT_BOT] }, events).points).toHaveLength(0)
  })

  it.each([
    { dimension: "device_class", value: "mobile", errors: "2", samples: "5 samples" },
    { dimension: "channel", value: "organic_search", errors: "3", samples: "9 samples" },
    { dimension: "route", value: "/four", errors: "1", samples: "4 samples" },
  ] as const)(
    "honours $dimension, whole-range samples, and page thresholds",
    async ({ dimension, value, errors, samples }) => {
      await setup({ ...selection, filter: [{ dimension, value }] })
      expect(tile("errors").getByTestId("stat-value").textContent).toBe(errors)
      expect(screen.getByTestId("report-tile-vital-lcp").textContent).toContain(samples)
      if (dimension === "route") {
        expect(screen.getByTestId("report-tile-blocked").textContent).toContain(
          "Sessions with an error",
        )
        expect(calls.some((call) => call.route === "sessions")).toBe(false)
        await waitFor(() =>
          expect(screen.getByTestId("breakdown-slowest-pages").textContent).toContain(
            "No pages have at least 5 LCP samples",
          ),
        )
      }
      if (dimension === "channel") {
        const custom = calls.filter((call) => call.route === "custom")
        expect(
          custom.every((call) =>
            call.filters.some((group) =>
              group.terms.some((term) => term.dimension === "session:channel"),
            ),
          ),
        ).toBe(true)
      }
    },
  )

  it("counts repeat people once and takes the exact whole-range percentile across days", async () => {
    events = [...diagnostics("2026-11-07"), ...events]
    // Yesterday's loads differ: an average of daily p75 values would be wrong.
    for (const event of events)
      if (event.day === "2026-11-07" && event.name === "web_vital")
        event.dimensions["prop:value"] = 100
    await setup({ from: "2026-11-07", to: "2026-11-09" })
    expect(tile("errors").getByTestId("stat-value").textContent).toBe("6")
    expect(tile("people-affected").getByTestId("stat-value").textContent).toBe("2")
    expect(tile("vital-lcp").getByTestId("stat-value").textContent).toBe("475ms")
    expect(screen.queryAllByTestId("stat-delta")).toHaveLength(0)
  })

  it("empty filtered selection retains its qualification", async () => {
    await setup({ ...selection, filter: [{ dimension: "device_class", value: "tablet" }] })
    await waitFor(() =>
      expect(screen.getByTestId("health-no-errors").textContent).toContain(
        "so far in this period with these filters",
      ),
    )
  })

  it("request failures remain errors, never empty capture guidance", async () => {
    boundary.runMetric.mockRejectedValue(new Error("diagnostics unavailable"))
    await setup()
    await waitFor(() => expect(screen.getAllByTestId("chart-error").length).toBeGreaterThan(0))
    expect(screen.queryByTestId("health-no-errors")).toBeNull()
    expect(screen.queryByTestId("health-no-vitals")).toBeNull()
  })

  it("restores comparisons for a concrete range after UTC midnight", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-11-08T23:59:59Z"))
    expect(resolveReport(selection, todayUtc(), "include-today").isPartial).toBe(true)
    vi.setSystemTime(new Date("2026-11-09T00:00:01Z"))
    const day = todayUtc()
    events = [...diagnostics("2026-11-07"), ...events]
    const { report } = await setup(selection, day)
    expect(report.isPartial).toBe(false)
    expect(screen.getByTestId("report-range").textContent).toContain(" vs ")
    expect(screen.getAllByTestId("stat-delta").length).toBeGreaterThan(0)
    expect(calls.some((call) => call.to === "2026-11-08")).toBe(true)
    const newToday = resolveReport(
      { from: day.toString(), to: day.add({ days: 1 }).toString() },
      day,
      "include-today",
    )
    expect(newToday.current.from.toString()).toBe("2026-11-09")
    expect(newToday.current.to.toString()).toBe("2026-11-10")
    expect(newToday.isPartial).toBe(true)
  })

  it("the real client and fake accept partial diagnostic queries but reject closed-day activity", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-11-08T12:00:00Z"))
    const fake = createFakeHandler()
    const client = createKansokuClient({
      baseUrl: "http://fake.test",
      token: "ksk_s_fake",
      fetch: ((input, init) => fake.fetch(new Request(input, init))) as typeof fetch,
    })
    const report = resolveReport(selection, today, "include-today")
    for (const figure of HEALTH_FIGURES)
      for (const query of figureQueries(figure, report.current, report)) {
        await expect(client.metrics.run(query)).resolves.toHaveProperty("points")
      }
    for (const route of ["users", "stickiness", "lifecycle", "retention"] as const) {
      await expect(
        client.metrics.run({ route, ...report.current, timeGrain: "day", filters: [] }),
      ).rejects.toMatchObject({ status: 400, code: "unclosed_observation_window" })
    }
    expect(fake.requests().some((request) => request.path === "/metrics/custom")).toBe(true)
  })
})
