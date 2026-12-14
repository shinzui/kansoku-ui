import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import { filterLabel, grainFor, reportSearchSchema, resolvePeriod, valueLabel } from "./search"
import { segmentSearchSchema } from "./segment"

const today = parseDate("2026-11-06")
const range = (period: { from: { toString(): string }; to: { toString(): string } }) =>
  `${period.from.toString()}..${period.to.toString()}`

describe("resolvePeriod", () => {
  it("defaults to the last thirty closed days and the thirty before", () => {
    const resolved = resolvePeriod({}, today)
    expect(range(resolved.current)).toBe("2026-10-07..2026-11-06")
    expect(range(resolved.previous)).toBe("2026-09-07..2026-10-07")
    expect(resolved.notice).toBeUndefined()
  })

  it("uses a valid period and the one of the same length before it", () => {
    const resolved = resolvePeriod({ from: "2026-10-01", to: "2026-10-08" }, today)
    expect(range(resolved.current)).toBe("2026-10-01..2026-10-08")
    expect(range(resolved.previous)).toBe("2026-09-24..2026-10-01")
  })

  it("falls back, and says so, for a malformed, half-given or empty period", () => {
    for (const search of [
      { from: "2026-13-01", to: "2026-10-08" },
      { from: "2026-10-01" },
      { from: "2026-10-08", to: "2026-10-08" },
      { from: "2026-10-09", to: "2026-10-08" },
      { from: "yesterday", to: "2026-10-08" },
      { from: "2026-12-01", to: "2026-12-10" },
    ]) {
      const resolved = resolvePeriod(search, today)
      expect(resolved.notice).toBe("invalid")
      expect(range(resolved.current)).toBe("2026-10-07..2026-11-06")
    }
  })

  it("clamps a period that ends after today or spans more than 366 days", () => {
    const late = resolvePeriod({ from: "2026-11-01", to: "2026-11-20" }, today)
    expect(range(late.current)).toBe("2026-11-01..2026-11-06")
    expect(late.notice).toBe("clamped")
    const long = resolvePeriod({ from: "2024-01-01", to: "2026-11-06" }, today)
    expect(long.current.to.compare(long.current.from)).toBe(366)
    expect(long.notice).toBe("clamped")
  })
})

describe("grainFor", () => {
  it("is day up to 92 days and week beyond", () => {
    expect(grainFor({ from: parseDate("2026-08-06"), to: today })).toBe("day")
    expect(grainFor({ from: parseDate("2026-08-05"), to: today })).toBe("week")
  })
})

describe("reportSearchSchema", () => {
  it("reads filters and drops malformed fields instead of failing", () => {
    expect(
      reportSearchSchema.parse({
        from: "2026-10-01",
        filter: [{ dimension: "channel", value: "organic_search" }],
      }),
    ).toEqual({ from: "2026-10-01", filter: [{ dimension: "channel", value: "organic_search" }] })
    expect(reportSearchSchema.parse({ filter: [{ dimension: "nope", value: "x" }] })).toEqual({})
    expect(reportSearchSchema.parse({ measure: "revenue", to: 42 })).toEqual({})
  })

  it("keeps a null value as a filter for 'not set'", () => {
    expect(
      reportSearchSchema.parse({ filter: [{ dimension: "country_code", value: null }] }).filter,
    ).toEqual([{ dimension: "country_code", value: null }])
  })
})

describe("the team parameter", () => {
  it("keeps a Meibo team ID and drops anything else without failing the page", () => {
    expect(reportSearchSchema.parse({ team: "team_00eng" }).team).toBe("team_00eng")
    expect(reportSearchSchema.parse({ team: "Engineering" }).team).toBeUndefined()
    expect(reportSearchSchema.parse({ team: "team_00eng; drop" }).team).toBeUndefined()
    expect(reportSearchSchema.parse({ team: 42, from: "2026-10-01" })).toEqual({
      from: "2026-10-01",
    })
  })

  it("round-trips through a segment's search with the period and filters", () => {
    const search = {
      from: "2026-10-01",
      to: "2026-10-08",
      filter: [{ dimension: "channel" as const, value: "Direct" }],
      team: "team_00eng",
    }
    expect(segmentSearchSchema.parse(reportSearchSchema.parse(search))).toEqual(search)
  })
})

describe("valueLabel", () => {
  it("labels channels, absent values and raw values", () => {
    expect(valueLabel("channel", "organic_search")).toBe("Organic search")
    expect(valueLabel("channel", "ai_assistant")).toBe("AI assistants")
    expect(valueLabel("channel", "direct")).toBe("Direct")
    expect(valueLabel("channel", "brand_new")).toBe("brand_new")
    expect(valueLabel("country_code", null)).toBe("Unknown")
    expect(valueLabel("referrer_host", null)).toBe("Direct / none")
    expect(valueLabel("utm_source", null)).toBe("None")
    expect(valueLabel("route", "/pricing")).toBe("/pricing")
    expect(valueLabel("host", "docs.example.com")).toBe("docs.example.com")
    expect(valueLabel("host", null)).toBe("No site")
  })

  it("reads a site filter from the URL and labels its chip", () => {
    const filter = [{ dimension: "host", value: "docs.example.com" }]
    expect(reportSearchSchema.parse({ filter }).filter).toEqual(filter)
    expect(filterLabel({ dimension: "host", value: "docs.example.com" })).toBe(
      "Site: docs.example.com",
    )
  })
})

describe("including today's unfinished UTC day", () => {
  const day = parseDate("2026-11-08")
  it("resolves Today and a multi-day partial range without changing complete presets", () => {
    for (const from of ["2026-11-08", "2026-11-06"]) {
      const result = resolvePeriod({ from, to: "2026-11-09" }, day, "include-today")
      expect(range(result.current)).toBe(`${from}..2026-11-09`)
      expect(result.isPartial).toBe(true)
      expect(result.canCompare).toBe(false)
      expect(result.notice).toBeUndefined()
    }
    expect(resolvePeriod({}, day, "include-today")).toEqual(resolvePeriod({}, day))
    const past = { from: "2026-10-01", to: "2026-11-08" }
    expect(resolvePeriod(past, day, "include-today")).toEqual(resolvePeriod(past, day))
    expect(resolvePeriod(past, day, "include-today").canCompare).toBe(true)
  })

  it("clamps at tomorrow exclusively, retains the span limit, and rejects future-only ranges", () => {
    const late = resolvePeriod({ from: "2026-11-06", to: "2026-12-01" }, day, "include-today")
    expect(range(late.current)).toBe("2026-11-06..2026-11-09")
    expect(late.notice).toBe("clamped")
    const long = resolvePeriod({ from: "2020-01-01", to: "2026-12-01" }, day, "include-today")
    expect(long.current.to.compare(long.current.from)).toBe(366)
    for (const search of [
      { from: "2026-11-09", to: "2026-11-10" },
      { from: "2026-02-30", to: "2026-11-09" },
      { from: "2026-11-09", to: "2026-11-09" },
      { from: "2026-11-08" },
    ]) {
      const result = resolvePeriod(search, day, "include-today")
      expect(result.notice).toBe("invalid")
      expect(result.isPartial).toBe(false)
      expect(range(result.current)).toBe("2026-10-09..2026-11-08")
    }
  })

  it("complete-day destinations adjust the effective range while retaining the request", () => {
    const todayOnly = resolvePeriod({ from: "2026-11-08", to: "2026-11-09" }, day)
    expect(todayOnly.closedDayAdjustment).toBe(true)
    expect(todayOnly.notice).toBe("invalid")
    const spanning = resolvePeriod({ from: "2026-11-06", to: "2026-11-09" }, day)
    expect(range(spanning.current)).toBe("2026-11-06..2026-11-08")
    expect(spanning.closedDayAdjustment).toBe(true)
    expect(spanning.canCompare).toBe(true)
  })

  it("a concrete Today bookmark becomes complete after UTC midnight", () => {
    const search = { from: "2026-11-08", to: "2026-11-09" }
    expect(resolvePeriod(search, day, "include-today").isPartial).toBe(true)
    const after = resolvePeriod(search, day.add({ days: 1 }), "include-today")
    expect(range(after.current)).toBe("2026-11-08..2026-11-09")
    expect(after.isPartial).toBe(false)
    expect(after.canCompare).toBe(true)
  })
})
