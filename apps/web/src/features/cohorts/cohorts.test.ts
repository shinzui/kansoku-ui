import { describe, expect, it } from "vitest"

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
