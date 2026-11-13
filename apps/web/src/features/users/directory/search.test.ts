import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import {
  formatTraits,
  MAX_TRAIT_FILTERS,
  parseTraits,
  resolveUsersPeriod,
  toFilterGroups,
  toggleTrait,
  traitFilterLabel,
  traitValueOf,
  usersSearchSchema,
  withoutPage,
} from "./search"

const today = parseDate("2026-11-12")

describe("usersSearchSchema", () => {
  it("drops malformed fields instead of failing", () => {
    expect(
      usersSearchSchema.parse({
        from: 20261001,
        traits: ["plan:pro"],
        order: "alphabetical",
        cohortOp: "maybe",
        first: 0,
        q: "user-01",
      }),
    ).toEqual({ q: "user-01" })
  })
})

describe("resolveUsersPeriod", () => {
  it("defaults to the last thirty complete UTC days", () => {
    const { current } = resolveUsersPeriod({}, today)
    expect(`${current.from}..${current.to}`).toBe("2026-10-13..2026-11-12")
  })

  it("ends a period at today, since only complete days are counted", () => {
    const resolved = resolveUsersPeriod({ from: "2026-11-01", to: "2026-11-20" }, today)
    expect(resolved.current.to.toString()).toBe("2026-11-12")
    expect(resolved.notice).toBe("clamped")
  })
})

describe("parseTraits", () => {
  it("reads equalities, a bare name as not set, and a numeric company size", () => {
    expect(parseTraits("plan:pro,country:JP,role,company_size:250")).toEqual([
      { trait: "plan", value: "pro" },
      { trait: "country", value: "JP" },
      { trait: "role", value: null },
      { trait: "company_size", value: 250 },
    ])
  })

  it("drops unknown traits, bad company sizes and duplicates", () => {
    expect(
      parseTraits("email:a@b.c,company_size:ten,company_size:-1,plan:pro,plan:pro,:x,%E0"),
    ).toEqual([{ trait: "plan", value: "pro" }])
  })

  it("keeps at most eight", () => {
    const text = Array.from({ length: 12 }, (_, at) => `country:C${at}`).join(",")
    expect(parseTraits(text)).toHaveLength(MAX_TRAIT_FILTERS)
  })

  it("round-trips values holding commas, colons and percent signs", () => {
    const filters = [
      { trait: "signup_source", value: "a,b:c%d" },
      { trait: "plan", value: null },
    ] as const
    const text = formatTraits(filters)
    expect(text).toBe("signup_source:a%2Cb:c%25d,plan")
    expect(parseTraits(text)).toEqual(filters)
  })

  it("is empty, and formats to nothing, without filters", () => {
    expect(parseTraits(undefined)).toEqual([])
    expect(formatTraits([])).toBeUndefined()
  })
})

describe("toggleTrait", () => {
  it("adds a value and removes it again", () => {
    const added = toggleTrait([], { trait: "plan", value: "pro" })
    expect(added).toEqual([{ trait: "plan", value: "pro" }])
    expect(toggleTrait(added, { trait: "plan", value: "pro" })).toEqual([])
  })

  it("tells a company size from the same text", () => {
    const filters = [{ trait: "company_size" as const, value: 12 }]
    expect(
      toggleTrait(filters, { trait: "company_size", value: traitValueOf("company_size", "12") }),
    ).toEqual([])
  })
})

describe("toFilterGroups", () => {
  it("ORs values of one trait, ANDs traits, and can leave one trait out", () => {
    const filters = parseTraits("plan:pro,country:JP,plan")
    expect(toFilterGroups(filters)).toEqual([
      {
        terms: [
          { dimension: "user:plan", op: "eq", value: "pro" },
          { dimension: "user:plan", op: "unset" },
        ],
      },
      { terms: [{ dimension: "user:country", op: "eq", value: "JP" }] },
    ])
    expect(toFilterGroups(filters, "plan")).toEqual([
      { terms: [{ dimension: "user:country", op: "eq", value: "JP" }] },
    ])
  })
})

describe("labels and paging", () => {
  it("labels a filter by its trait and value", () => {
    expect(traitFilterLabel({ trait: "signup_source", value: null })).toBe("Signup source: Not set")
    expect(traitFilterLabel({ trait: "company_size", value: 48 })).toBe("Company size: 48")
  })

  it("drops the page when the selection changes", () => {
    expect(withoutPage({ q: "x", first: 50, after: "c" })).toEqual({ q: "x" })
  })
})
