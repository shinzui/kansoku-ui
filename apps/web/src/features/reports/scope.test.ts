import { describe, expect, it } from "vitest"

import { applyFilters, blockedReason, honours, type Population } from "./scope"
import { REPORT_DIMENSION_IDS, REPORT_DIMENSIONS } from "./search"

const POPULATIONS: Population[] = ["session", "event", "both"]

describe("honours", () => {
  it("honours visit dimensions everywhere, sources only on sessions, pages only on events", () => {
    for (const dimension of REPORT_DIMENSION_IDS) {
      const kind = REPORT_DIMENSIONS[dimension].kind
      for (const population of POPULATIONS) {
        const expected =
          kind === "visit" ||
          (kind === "acquisition" && population === "session") ||
          (kind === "page" && population === "event")
        expect(honours(population, dimension), `${dimension} on ${population}`).toBe(expected)
      }
    }
  })

  it("honours nothing on key-event conversions", () => {
    for (const dimension of REPORT_DIMENSION_IDS)
      expect(honours("conversion", dimension)).toBe(false)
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

  it("blocks sources on events and both sources and pages on combined figures", () => {
    expect(applyFilters("event", filters).blocked).toEqual([filters[0]])
    expect(applyFilters("both", filters).blocked).toEqual([filters[0], filters[3]])
    expect(applyFilters("both", filters).filters).toHaveLength(2)
  })

  it("blocks every filter on key-event conversions, and says why", () => {
    expect(applyFilters("conversion", filters)).toEqual({ filters: [], blocked: filters })
    expect(blockedReason("conversion", filters[3] as (typeof filters)[number])).toMatch(
      /Key events are not filtered/,
    )
  })

  it("applies nothing and blocks nothing without filters", () => {
    expect(applyFilters("event", [])).toEqual({ filters: [], blocked: [] })
  })
})
