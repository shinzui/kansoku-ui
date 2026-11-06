import { parseDate } from "@internationalized/date"
import type { MetricResult } from "@kansoku-ui/api"
import { toWireParams, validateBounds } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { viewsPerSession, WEB_FIGURES } from "./figures"

const period = { from: parseDate("2026-10-01"), to: parseDate("2026-10-04") }
const today = parseDate("2026-11-06")

const series = (values: (number | null)[], metric = "m"): MetricResult => ({
  metric,
  points: values.flatMap((value, index) =>
    value === null ? [] : [{ bucket: `2026-10-0${index + 1}`, group: {}, value }],
  ),
})

const figure = (id: string) => {
  const found = WEB_FIGURES.find((candidate) => candidate.id === id)
  if (!found) throw new Error(id)
  return found
}

describe("WEB_FIGURES", () => {
  it("are six valid queries within ADR-8's eight answers", () => {
    expect(WEB_FIGURES.map((candidate) => candidate.id)).toEqual([
      "visitors",
      "page-views",
      "sessions",
      "bounce-rate",
      "session-length",
      "views-per-session",
    ])
    for (const candidate of WEB_FIGURES) {
      const queries = candidate.queries(period, [], "day")
      expect(queries.length).toBeLessThanOrEqual(8)
      for (const query of queries) expect(validateBounds(query, today)).toEqual({ ok: true })
    }
  })

  it("draw visitors per day, even at a weekly grain, and count them once over the period", () => {
    const [daily, whole] = figure("visitors").queries(period, [], "week")
    expect(Object.fromEntries(toWireParams(daily as never))).toMatchObject({
      events: "page_view",
      aggregation: "unique_count",
      timeGrain: "day",
    })
    expect(Object.fromEntries(toWireParams(whole as never))).toMatchObject({
      events: "page_view",
      aggregation: "unique_count",
      timeGrain: "none",
    })
  })

  it("headline visitors as the whole-range count and page views as the total", () => {
    const whole = { metric: "custom", points: [{ bucket: null, group: {}, value: 42 }] }
    const visitors = figure("visitors").combine([series([10, 20, 30]), whole])
    expect(visitors.headline).toBe(42)
    expect(visitors.series.points).toHaveLength(3)
    expect(
      figure("visitors").combine([series([10, 20, 30]), { metric: "", points: [] }]).headline,
    ).toBeNull()
    expect(figure("page-views").combine([series([10, 20, 30])]).headline).toBe(60)
  })

  it("weight the bounce rate by sessions", () => {
    const { headline, series: drawn } = figure("bounce-rate").combine([
      series([0.1, 0.5]),
      series([10, 100]),
    ])
    expect(headline).toBeCloseTo(51 / 110)
    expect(drawn.points.map((point) => point.value)).toEqual([0.1, 0.5])
  })

  it("divide page views by sessions, leaving a zero-session bucket absent", () => {
    const views = series([30, 12, 40])
    const sessions = series([10, 0, null])
    expect(viewsPerSession(views, sessions).points).toEqual([
      { bucket: "2026-10-01", group: {}, value: 3 },
    ])
    const { headline } = figure("views-per-session").combine([views, series([10, 0, 20])])
    expect(headline).toBe(2.7)
  })

  it("have no headline without sessions", () => {
    expect(figure("views-per-session").combine([series([3]), series([0])]).headline).toBeNull()
    expect(figure("bounce-rate").combine([series([0.3]), series([0])]).headline).toBeNull()
  })
})
