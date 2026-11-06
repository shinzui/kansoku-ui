import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import { grainFor, reportSearchSchema, resolvePeriod, valueLabel } from "./search"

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
  })
})
