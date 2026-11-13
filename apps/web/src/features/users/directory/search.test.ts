import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import {
  directoryInputOf,
  formatTraits,
  hasDirectoryFilters,
  MAX_TRAIT_FILTERS,
  parseTraits,
  resolveUsersPeriod,
  toDirectoryTerms,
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

describe("directoryInputOf", () => {
  const period = { from: parseDate("2026-10-13"), to: parseDate("2026-11-12") }

  it("maps the URL onto kansoku's /users selection", () => {
    const search = usersSearchSchema.parse({
      q: " acme ",
      order: "first_seen",
      cohort: "c-1",
      cohortOp: "not_in",
    })
    const traits = parseTraits("plan:pro,plan:free,country:JP,role")
    const { input, unsupported } = directoryInputOf(search, period, traits)
    expect(unsupported).toEqual([])
    expect(input).toEqual({
      from: "2026-10-13",
      to: "2026-11-12",
      order: "first_seen",
      search: "acme",
      traits: [
        { dimension: "user:plan", op: "in", value: ["pro", "free"] },
        { dimension: "user:role", op: "unset" },
        { dimension: "user:country", op: "eq", value: "JP" },
      ],
      cohort: { id: "c-1", op: "neq" },
    })
  })

  it("defaults to most recently active and includes cohort members with eq", () => {
    const { input } = directoryInputOf(usersSearchSchema.parse({ cohort: "c-2" }), period, [])
    expect(input.order).toBe("last_seen")
    expect(input.cohort).toEqual({ id: "c-2", op: "eq" })
    expect(input.traits).toBeUndefined()
  })

  it("reports a trait whose values cannot be one kansoku term", () => {
    const { terms, unsupported } = toDirectoryTerms(parseTraits("plan,plan:pro,company_size:12"))
    expect(unsupported).toEqual(["plan"])
    expect(terms).toEqual([{ dimension: "user:company_size", op: "eq", value: 12 }])
  })

  it("knows when anything beyond the period narrows the directory", () => {
    expect(hasDirectoryFilters(usersSearchSchema.parse({}), [])).toBe(false)
    expect(hasDirectoryFilters(usersSearchSchema.parse({ q: "  " }), [])).toBe(false)
    expect(hasDirectoryFilters(usersSearchSchema.parse({ q: "a" }), [])).toBe(true)
    expect(hasDirectoryFilters(usersSearchSchema.parse({}), parseTraits("plan:pro"))).toBe(true)
  })
})
