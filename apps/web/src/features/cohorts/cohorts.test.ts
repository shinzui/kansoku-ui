import { parseDate } from "@internationalized/date"
import type { MetricQuery } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import {
  activeMembersQuery,
  cohortFilter,
  compositionQuery,
  overlapQuery,
  overlapShare,
  withCohort,
} from "./cohort-queries"
import {
  cohortFormSchema,
  describeCohort,
  emptyCondition,
  fromWireDefinition,
  parseMemberIds,
  toWireDefinition,
} from "./cohort-schemas"

const POWER_USERS = {
  name: "power_users",
  kind: "behavioural" as const,
  conditions: [
    {
      did: "feature_used",
      atLeast: 3,
      withinDays: 30,
      filters: [{ dimension: "prop:feature", op: "eq" as const, value: "export" }],
    },
    { didNot: "subscription_cancelled", withinDays: 90 },
  ],
  traits: [{ dimension: "user:plan", op: "eq" as const, value: "pro" }],
}

describe("the cohort form's value", () => {
  it("round-trips the guide's definition", () => {
    expect(toWireDefinition(fromWireDefinition(POWER_USERS))).toEqual(POWER_USERS)
  })

  it("keeps OR filters as one group", () => {
    const definition = {
      name: "x",
      kind: "behavioural" as const,
      traits: [
        {
          or: [
            { dimension: "user:plan", op: "eq" as const, value: "pro" },
            { dimension: "user:plan", op: "eq" as const, value: "team" },
          ],
        },
      ],
    }
    expect(toWireDefinition(fromWireDefinition(definition))).toEqual(definition)
  })

  it("makes a static cohort a name and a kind", () => {
    const value = {
      name: "q3_beta",
      kind: "static" as const,
      conditions: [emptyCondition()],
      traits: [],
    }
    expect(toWireDefinition(value)).toEqual({ name: "q3_beta", kind: "static" })
  })

  it("describes a cohort for the list", () => {
    expect(describeCohort({ definition: POWER_USERS })).toBe(
      "did feature_used ≥3 in 30d (filtered) · did not subscription_cancelled in 90d · 1 trait",
    )
  })
})

const problemsOf = (value: unknown) =>
  cohortFormSchema.safeParse(value).error?.issues.map((issue) => issue.path.join(".")) ?? []

describe("cohortFormSchema", () => {
  const valid = {
    name: "x",
    kind: "behavioural",
    conditions: [{ ...emptyCondition(), event: "a" }],
    traits: [],
  }
  it("accepts a valid cohort", () => {
    expect(problemsOf(valid)).toEqual([])
  })

  it("requires a name, an event, and a behavioural condition or trait", () => {
    expect(problemsOf({ ...valid, name: "" })).toEqual(["name"])
    expect(problemsOf({ ...valid, conditions: [emptyCondition()] })).toEqual(["conditions.0.event"])
    expect(problemsOf({ ...valid, conditions: [] })).toEqual(["conditions"])
    expect(problemsOf({ ...valid, kind: "static", conditions: [] })).toEqual([])
  })

  it("bounds days and occurrences", () => {
    const condition = { ...emptyCondition(), event: "a" }
    expect(problemsOf({ ...valid, conditions: [{ ...condition, withinDays: 366 }] })).toEqual([
      "conditions.0.withinDays",
    ])
    expect(problemsOf({ ...valid, conditions: [{ ...condition, atLeast: 3, atMost: 2 }] })).toEqual(
      ["conditions.0.atMost"],
    )
    expect(problemsOf({ ...valid, conditions: [{ ...condition, atLeast: -1 }] })).toEqual([
      "conditions.0.atLeast",
    ])
    expect(problemsOf({ ...valid, conditions: [1, 2, 3, 4, 5].map(() => condition) })).toEqual([
      "conditions",
    ])
  })
})

describe("parseMemberIds", () => {
  it("trims, splits, and dedupes case-sensitively", () => {
    expect(parseMemberIds("alice\nbob\nalice\n")).toEqual({
      ids: ["alice", "bob"],
      duplicates: 1,
      tooLong: [],
    })
    expect(parseMemberIds(" a, b\tc\n\nA ").ids).toEqual(["a", "b", "c", "A"])
    expect(parseMemberIds("").ids).toEqual([])
  })

  it("names the line of an ID over the limit", () => {
    expect(parseMemberIds(`ok\n${"x".repeat(1025)}`).tooLong).toEqual([2])
    expect(parseMemberIds("x".repeat(1024)).tooLong).toEqual([])
  })
})

describe("cohort query recipes", () => {
  const ID = "00000000-0000-4000-8000-000000000001"
  const OTHER = "00000000-0000-4000-8000-000000000002"

  it("is a filter, appended to what a query already filters", () => {
    expect(cohortFilter(ID)).toEqual({ terms: [{ dimension: "cohort", op: "eq", value: ID }] })
    const existing = { terms: [{ dimension: "source", op: "eq" as const, value: "web" }] }
    const query = {
      route: "events",
      from: parseDate("2026-07-01"),
      to: parseDate("2026-07-31"),
      filters: [existing],
    } as MetricQuery
    expect(withCohort(query, ID).filters).toEqual([existing, cohortFilter(ID)])
    expect(query.filters).toEqual([existing])
  })

  it("asks for the members active each calendar day", () => {
    const query = activeMembersQuery(ID, { from: "2026-07-01", to: "2026-07-31" })
    expect(query).toMatchObject({ route: "users", window: "calendar", timeGrain: "day" })
    expect(query.filters).toEqual([cohortFilter(ID)])
  })

  it("reads a composition from one closed day of a rolling window", () => {
    const query = compositionQuery(ID, "country_code", "2026-07-31")
    expect(query).toMatchObject({ route: "users", window: "rolling30", groupBy: ["country_code"] })
    expect(query.from.toString()).toBe("2026-07-30")
    expect(query.to.toString()).toBe("2026-07-31")
  })

  it("reads an overlap as one cohort filtered and the other grouped", () => {
    const query = overlapQuery(ID, OTHER, "2026-07-31")
    expect(query.groupBy).toEqual([`cohort:${OTHER}`])
    expect(query.filters).toEqual([cohortFilter(ID)])
  })

  it("answers an overlap as a share, and nothing when nobody is on either side", () => {
    const point = (side: string, value: number) => ({
      bucket: "2026-07-30",
      group: { [`cohort:${OTHER}`]: side },
      value,
    })
    const result = (points: ReturnType<typeof point>[]) => ({ metric: "users", points })
    expect(overlapShare(result([point("in", 30), point("out", 70)]), OTHER)).toBe(0.3)
    expect(overlapShare(result([point("out", 70)]), OTHER)).toBe(0)
    expect(overlapShare(result([point("in", 0), point("out", 0)]), OTHER)).toBeNull()
    expect(overlapShare(result([]), OTHER)).toBeNull()
  })
})
