import { parseDate } from "@internationalized/date"
import type { FilterGroup, MetricQuery } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { type Breakdown, marketingBreakdowns, WEB_BREAKDOWNS } from "./breakdowns"
import type { ReportFigure } from "./figures"
import { WEB_FIGURES } from "./figures"
import { ERROR_BREAKDOWNS } from "./health/errors"
import { HEALTH_FIGURES } from "./health/prefetch"
import { SLOWEST_PAGES } from "./health/vitals"
import { convertedFigure, keyEventFigures } from "./key-events/figures"
import { applyFilters, scopeQuery } from "./scope"
import type { ReportFilter } from "./search"

// IR-2 AC-3: under a site filter every Reports figure is scoped to the site, none blocked and none
// silently counting every site.

const period = { from: parseDate("2026-10-01"), to: parseDate("2026-11-01") }
const SITE: ReportFilter = { dimension: "host", value: "docs.example.com" }
const SOURCE: ReportFilter = { dimension: "channel", value: "organic_search" }

const keyEvents = keyEventFigures([
  {
    id: "a",
    event: "signup",
    role: "conversion",
    description: "",
    metricName: "key:conversion:signup",
  },
  {
    id: "b",
    event: "share",
    role: "important",
    description: "",
    metricName: "key:important:share",
  },
])
const FIGURES: readonly ReportFigure[] = [
  ...WEB_FIGURES,
  ...HEALTH_FIGURES,
  ...keyEvents,
  convertedFigure(["signup"]),
]
const BREAKDOWNS: readonly Breakdown[] = [
  ...WEB_BREAKDOWNS,
  ...marketingBreakdowns(["signup"]),
  ...ERROR_BREAKDOWNS,
  SLOWEST_PAGES,
]

const terms = (query: MetricQuery) =>
  query.filters.flatMap((group: FilterGroup) => group.terms).filter((term) => "dimension" in term)

function figureQueries(figure: ReportFigure, filters: ReportFilter[]) {
  const applied = applyFilters(figure.population, filters)
  return {
    blocked: applied.blocked,
    queries: figure.queries(period, applied.filters, "day").map(scopeQuery),
  }
}

function columnQueries(breakdown: Breakdown, filters: ReportFilter[]) {
  return breakdown.views.flatMap((view) =>
    view.columns.map((column) => {
      const applied = applyFilters(column.population, filters)
      return {
        name: `${breakdown.id}/${view.id}/${column.label}`,
        blocked: applied.blocked,
        queries: column.queries(period, applied.filters, view.dimension).map(scopeQuery),
      }
    }),
  )
}

function expectScopedToSite(name: string, queries: readonly MetricQuery[]) {
  expect(queries.length, name).toBeGreaterThan(0)
  for (const query of queries) {
    const all = terms(query)
    expect(all, `${name} on ${query.route}`).toContainEqual({
      dimension: "host",
      op: "eq",
      value: "docs.example.com",
    })
    expect(
      all.some((term) => term.dimension === "session:host"),
      `${name} on ${query.route} sends session:host`,
    ).toBe(false)
  }
}

describe("a site filter", () => {
  it("scopes every figure on every tab, blocking none", () => {
    for (const figure of FIGURES) {
      const { blocked, queries } = figureQueries(figure, [SITE])
      expect(blocked, figure.id).toEqual([])
      expectScopedToSite(figure.id, queries)
    }
  })

  it("scopes every breakdown column, blocking none", () => {
    for (const breakdown of BREAKDOWNS) {
      for (const { name, blocked, queries } of columnQueries(breakdown, [SITE])) {
        expect(blocked, name).toEqual([])
        expectScopedToSite(name, queries)
      }
    }
  })

  it("stays on the event beside a source filter that moves to the visit", () => {
    const pageViews = WEB_FIGURES.find((figure) => figure.id === "page-views") as ReportFigure
    const [query] = figureQueries(pageViews, [SOURCE, SITE]).queries
    expect(query && terms(query)).toEqual([
      { dimension: "session:channel", op: "eq", value: "organic_search" },
      { dimension: "host", op: "eq", value: "docs.example.com" },
    ])
  })

  it("sends a missing site as unset", () => {
    const sessions = WEB_FIGURES.find((figure) => figure.id === "sessions") as ReportFigure
    const [query] = figureQueries(sessions, [{ dimension: "host", value: null }]).queries
    expect(query?.route).toBe("sessions")
    expect(query && terms(query)).toEqual([{ dimension: "host", op: "unset" }])
  })
})
