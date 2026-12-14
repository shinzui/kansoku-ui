import { parseDate } from "@internationalized/date"
import { isClosedDayRoute } from "@kansoku-ui/api"
import { QueryClient } from "@tanstack/react-query"
import { describe, expect, it, vi } from "vitest"

import { WEB_FIGURES } from "./figures"
import { HEALTH_FIGURES, prefetchHealth } from "./health/prefetch"
import { figureQueries, prefetchFigures, resolveReport } from "./report-context"
import { reportPeriodPolicy } from "./search"

const runMetric = vi.hoisted(() =>
  vi.fn(async () => ({ ok: true, data: { metric: "test", points: [] } })),
)
const runTeamMetric = vi.hoisted(() =>
  vi.fn(async () => ({ ok: true, data: { metric: "test", points: [] } })),
)
vi.mock("@/server/kansoku", () => ({ runMetric, runTeamMetric }))

const today = parseDate("2026-11-08")
const search = { from: "2026-11-08", to: "2026-11-09" }

describe("a report narrowed to a Meibo team", () => {
  it("sends every Web figure through the team route, and none without a team", async () => {
    runMetric.mockClear()
    runTeamMetric.mockClear()
    const report = resolveReport({ ...search, team: "team_00eng" }, today)
    expect(report.team).toBe("team_00eng")
    const client = new QueryClient()
    await prefetchFigures(client, "default", WEB_FIGURES, report)
    expect(runMetric).not.toHaveBeenCalled()
    expect(runTeamMetric).toHaveBeenCalled()
    for (const call of runTeamMetric.mock.calls as unknown as [{ data: { team: string } }][]) {
      expect(call[0].data.team).toBe("team_00eng")
    }
    client.clear()

    runTeamMetric.mockClear()
    const plain = new QueryClient()
    await prefetchFigures(plain, "default", WEB_FIGURES, resolveReport(search, today))
    expect(runTeamMetric).not.toHaveBeenCalled()
    expect(runMetric).toHaveBeenCalled()
    plain.clear()
  })
})

describe("report period policy and prefetch", () => {
  it("opts only the exact Health route into today, including a trailing slash", () => {
    for (const path of ["/reports/health", "/reports/health/"]) {
      const report = resolveReport(search, today, reportPeriodPolicy(path))
      expect(report.isPartial).toBe(true)
      expect(report.current.from.toString()).toBe(search.from)
      expect(report.current.to.toString()).toBe(search.to)
      expect(report.search).toBe(search)
    }
    for (const path of [
      "/reports",
      "/reports/marketing",
      "/reports/segment",
      "/reports/health/other",
    ]) {
      const report = resolveReport(search, today, reportPeriodPolicy(path))
      expect(report.isPartial).toBe(false)
      expect(report.canCompare).toBe(true)
      expect(report.closedDayAdjustment).toBe(true)
      expect(report.current.to.toString()).toBe("2026-11-08")
    }
  })

  it("prefetches only the selected partial range and every Health route accepts it", async () => {
    runMetric.mockClear()
    const report = resolveReport(search, today, reportPeriodPolicy("/reports/health"))
    const queries = HEALTH_FIGURES.flatMap((figure) =>
      figureQueries(figure, report.current, report),
    )
    expect(queries.length).toBeGreaterThan(0)
    expect(queries.every((query) => !isClosedDayRoute(query.route))).toBe(true)
    const client = new QueryClient()
    await prefetchHealth(client, "default", report)
    expect(runMetric).toHaveBeenCalled()
    for (const call of runMetric.mock.calls as unknown as [
      { data: { query: { from: string; to: string } } },
    ][]) {
      expect(call[0].data.query).toMatchObject(search)
    }
    client.clear()
  })

  it("still prefetches both complete periods", async () => {
    runMetric.mockClear()
    const report = resolveReport({ from: "2026-11-01", to: "2026-11-08" }, today, "include-today")
    const client = new QueryClient()
    await prefetchHealth(client, "default", report)
    const calls = runMetric.mock.calls as unknown as [
      { data: { query: { from: string; to: string } } },
    ][]
    expect(new Set(calls.map(([args]) => args.data.query.to))).toEqual(
      new Set(["2026-11-08", "2026-11-01"]),
    )
    client.clear()
  })
  it("complete-day prefetch uses the destination's effective range even for a Health return link", async () => {
    for (const from of ["2026-11-06", "2026-11-08"]) {
      runMetric.mockClear()
      const requested = { from, to: "2026-11-09", tab: "health" }
      const report = resolveReport(requested, today, reportPeriodPolicy("/reports/segment"))
      const client = new QueryClient()
      await prefetchFigures(client, "default", WEB_FIGURES, report)
      expect(report.search).toBe(requested)
      expect(report.closedDayAdjustment).toBe(true)
      const calls = runMetric.mock.calls as unknown as [
        { data: { query: { from: string; to: string } } },
      ][]
      expect(calls.length).toBeGreaterThan(0)
      expect(calls.every(([args]) => args.data.query.to <= today.toString())).toBe(true)
      expect(
        calls.some(
          ([args]) =>
            args.data.query.from === report.current.from.toString() &&
            args.data.query.to === report.current.to.toString(),
        ),
      ).toBe(true)
      client.clear()
    }
  })
})
