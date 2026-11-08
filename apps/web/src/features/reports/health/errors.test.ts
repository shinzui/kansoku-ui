import { parseDate } from "@internationalized/date"
import type { MetricQuery, MetricResult } from "@kansoku-ui/api"
import { toWireParams, validateBounds } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { applyFilters, scopeQuery } from "../scope"
import type { ReportFilter } from "../search"
import { ERROR_BREAKDOWNS, ERROR_FIGURES, errorReportState, NOT_BOT } from "./errors"

const period = { from: parseDate("2026-10-01"), to: parseDate("2026-10-04") }
const today = parseDate("2026-11-06")

const whole = (value: number): MetricResult => ({
  metric: "m",
  points: [{ bucket: null, group: {}, value }],
})
const daily = (values: number[]): MetricResult => ({
  metric: "m",
  points: values.map((value, index) => ({ bucket: `2026-10-0${index + 1}`, group: {}, value })),
})

const figure = (id: string) => {
  const found = ERROR_FIGURES.find((candidate) => candidate.id === id)
  if (!found) throw new Error(id)
  return found
}

const allQueries = (filters = applyFilters("event", []).filters): MetricQuery[] => [
  ...ERROR_FIGURES.flatMap((candidate) => candidate.queries(period, filters, "day")),
  ...ERROR_BREAKDOWNS.flatMap((breakdown) =>
    breakdown.views.flatMap((view) =>
      view.columns.flatMap((column) => column.queries(period, filters, view.dimension)),
    ),
  ),
]

describe("the error report's queries", () => {
  it("count client_error through the custom route without bots, within kansoku's bounds", () => {
    const errorQueries = allQueries().filter(
      (query) => query.route === "custom" && query.events?.includes("client_error"),
    )
    expect(errorQueries.length).toBeGreaterThan(8)
    for (const query of allQueries()) {
      expect(validateBounds(query, today)).toEqual({ ok: true })
      // kansoku's session route already leaves out any session containing a bot event.
      if (query.route === "sessions") continue
      expect(query.route).toBe("custom")
      expect(query.filters).toContainEqual(NOT_BOT)
    }
    for (const query of errorQueries) {
      if (query.route !== "custom") continue
      expect(query.events).toEqual(["client_error"])
    }
    expect(toWireParams(errorQueries[0] as MetricQuery).getAll("filter")).toContain(
      '{"dimension":"is_bot","op":"eq","value":false}',
    )
  })

  it("honours page, device and source filters, sending a source as the session dimension", () => {
    const filters: ReportFilter[] = [
      { dimension: "route", value: "/pricing" },
      { dimension: "channel", value: "organic_search" },
      { dimension: "device_class", value: "mobile" },
    ]
    const blockedBy = (population: "event" | "session") =>
      applyFilters(population, filters).blocked.map((filter) => filter.dimension)
    for (const candidate of ERROR_FIGURES) {
      if (candidate.id === "sessions-with-error") {
        expect(candidate.population).toBe("session")
        expect(blockedBy("session")).toEqual(["route"])
      } else {
        expect(candidate.population).toBe("event")
        expect(blockedBy("event")).toEqual([])
      }
    }
    const scoped = allQueries(applyFilters("event", filters).filters)
      .filter((query) => query.route !== "sessions")
      .map(scopeQuery)
    for (const query of scoped) {
      const dimensions = query.filters.flatMap((group) => group.terms.map((term) => term.dimension))
      expect(dimensions).toContain("session:channel")
      expect(dimensions).toContain("route")
      expect(dimensions).toContain("device_class")
    }
  })
})

describe("the error figures", () => {
  it("take the share of sessions from the two session counts, bucket by bucket", () => {
    const share = figure("sessions-with-error").combine([daily([3, 1]), daily([100, 200])])
    expect(share.headline).toBeCloseTo(4 / 300)
    expect(share.caption).toBe("4 of 300 sessions")
    expect(share.series.points.map((point) => point.value)).toEqual([0.03, 0.005])
  })

  it("show no percentage for a period without sessions", () => {
    const empty = { metric: "m", points: [] }
    const share = figure("sessions-with-error").combine([empty, empty])
    expect(share.headline).toBeNull()
    expect(share.caption).toBeUndefined()
  })

  it("select whole sessions by client_error, leaving the total unselected", () => {
    const [selected, total] = figure("sessions-with-error").queries(period, [], "day")
    expect(toWireParams(selected as MetricQuery).get("containsEvent")).toBe("client_error")
    expect(toWireParams(total as MetricQuery).has("containsEvent")).toBe(false)
  })

  it("give errors per person to one decimal, over the period's people", () => {
    const perPerson = figure("errors-per-person").combine([
      daily([10, 12]),
      daily([4, 5]),
      whole(7),
    ])
    expect(perPerson.headline).toBe(3.1)
  })

  it("count people affected once over the period", () => {
    expect(figure("people-affected").combine([daily([4, 5]), whole(7)]).headline).toBe(7)
  })
})

describe("errorReportState", () => {
  it("waits, explains no data, says a period is clear, or draws the report", () => {
    expect(errorReportState(undefined, 3)).toBe("loading")
    expect(errorReportState(0, 0)).toBe("never")
    expect(errorReportState(null, 0)).toBe("never")
    expect(errorReportState(0, 31)).toBe("clear")
    expect(errorReportState(61, 0)).toBe("errors")
  })
})
