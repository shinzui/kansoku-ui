import { parseDate } from "@internationalized/date"
import type { MetricQuery } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { applyFilters, blockedReason, honours, type Population, scopeQuery } from "./scope"
import { REPORT_DIMENSION_IDS, REPORT_DIMENSIONS } from "./search"

const POPULATIONS: Population[] = ["session", "event", "both"]

describe("honours", () => {
  it("honours visit and source dimensions everywhere, pages only on events", () => {
    for (const dimension of REPORT_DIMENSION_IDS) {
      const kind = REPORT_DIMENSIONS[dimension].kind
      for (const population of POPULATIONS) {
        const expected = kind === "visit" || kind === "acquisition" || population === "event"
        expect(honours(population, dimension), `${dimension} on ${population}`).toBe(expected)
      }
    }
  })

  it("honours on key-event conversions what sessions honour", () => {
    for (const dimension of REPORT_DIMENSION_IDS)
      expect(honours("conversion", dimension)).toBe(honours("session", dimension))
  })
})

describe("applyFilters", () => {
  const filters = [
    { dimension: "channel" as const, value: "organic_search" },
    { dimension: "device_class" as const, value: "mobile" },
    { dimension: "country_code" as const, value: null },
    { dimension: "route" as const, value: "/pricing" },
  ]

  it("turns honoured filters into one group each, eq or unset", () => {
    expect(applyFilters("session", filters)).toEqual({
      filters: [
        { terms: [{ dimension: "channel", op: "eq", value: "organic_search" }] },
        { terms: [{ dimension: "device_class", op: "eq", value: "mobile" }] },
        { terms: [{ dimension: "country_code", op: "unset" }] },
      ],
      blocked: [{ dimension: "route", value: "/pricing" }],
    })
  })

  it("blocks pages on sessions and on combined figures, and nothing on events", () => {
    expect(applyFilters("event", filters).blocked).toEqual([])
    expect(applyFilters("both", filters).blocked).toEqual([filters[3]])
    expect(applyFilters("both", filters).filters).toHaveLength(3)
  })

  it("blocks only a page filter on key-event conversions, and says why", () => {
    const { blocked } = applyFilters("conversion", filters)
    expect(blocked.map((filter) => filter.dimension)).toEqual(["route"])
    expect(blockedReason("conversion", filters[3] as (typeof filters)[number])).toMatch(
      /credited to the visit/,
    )
  })

  it("applies nothing and blocks nothing without filters", () => {
    expect(applyFilters("event", [])).toEqual({ filters: [], blocked: [] })
  })
})

const dimensions = (query: MetricQuery) =>
  query.filters.flatMap((group) => group.terms.map((term) => term.dimension))

describe("scopeQuery", () => {
  const period = { from: parseDate("2026-10-01"), to: parseDate("2026-10-08") }
  const filters = applyFilters("event", [
    { dimension: "channel", value: "organic_search" },
    { dimension: "entry_page", value: "/pricing" },
    { dimension: "device_class", value: "mobile" },
  ]).filters

  it("sends a source to page views, users and custom as the visit's", () => {
    for (const route of ["page-views", "users", "custom"] as const) {
      const query = scopeQuery({ route, ...period, filters } as MetricQuery)
      expect(dimensions(query)).toEqual(["session:channel", "session:entry_page", "device_class"])
    }
  })

  it("leaves sessions and acquisition alone, which read a source as the visit's already", () => {
    for (const route of ["sessions", "acquisition"] as const) {
      const query = { route, ...period, filters } as MetricQuery
      expect(scopeQuery(query)).toBe(query)
    }
  })
})
