import type { MetricQuerySearch } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import {
  definitionFormSchema,
  describeDefinition,
  emptyComponent,
  emptyDefinition,
  fromWireDefinition,
  toWireDefinition,
} from "./definition-schemas"
import { definitionFromQuery, parseFromParameter } from "./from-query"

const PAID_REVENUE = {
  name: "paid_revenue",
  description: "Revenue from paid plans",
  eventNames: ["payment_completed"],
  aggregation: "sum" as const,
  aggregationProperty: "amount",
  filters: ["prop:plan:eq:pro|prop:plan:eq:enterprise"],
  groupBy: ["prop:plan"],
  timeGrain: "day" as const,
}

describe("the definition form's value", () => {
  it("round-trips the guide's definition", () => {
    expect(toWireDefinition(fromWireDefinition(PAID_REVENUE))).toEqual(PAID_REVENUE)
  })

  it("makes a ratio's components ungrouped and without a grain", () => {
    const wire = toWireDefinition({
      ...emptyDefinition(),
      kind: "ratio",
      name: "rate",
      numerator: { ...emptyComponent(), eventNames: ["a"], aggregation: "unique_count" },
      denominator: { ...emptyComponent(), eventNames: ["b"], aggregation: "unique_count" },
    })
    if (!("numerator" in wire)) throw new Error("expected a ratio")
    expect(wire.numerator.groupBy).toEqual([])
    expect(wire.numerator.timeGrain).toBeNull()
    expect(describeDefinition({ definition: wire })).toBe("unique_count of a ÷ unique_count of b")
  })

  it("omits a property the aggregation does not use", () => {
    const wire = toWireDefinition({
      ...emptyDefinition(),
      name: "x",
      eventNames: ["a"],
      aggregationProperty: "stale",
    })
    expect(wire).not.toHaveProperty("aggregationProperty")
  })

  it("round-trips a percentile with its quantile, and an older definition without one", () => {
    const p95 = {
      ...PAID_REVENUE,
      name: "lcp_p95",
      eventNames: ["web_vital"],
      aggregation: "percentile" as const,
      aggregationProperty: "value",
      quantile: 0.95,
      groupBy: [],
    }
    expect(toWireDefinition(fromWireDefinition(p95))).toEqual(p95)
    expect(fromWireDefinition(PAID_REVENUE).quantile).toBe(0.75)
    expect(toWireDefinition(fromWireDefinition(PAID_REVENUE))).not.toHaveProperty("quantile")
    expect(describeDefinition({ definition: { ...p95, timeGrain: null } })).toBe(
      "p95 of value over web_vital",
    )
  })

  it("refuses a percentile on a ratio's side and a quantile outside (0, 1)", () => {
    const side = { ...emptyComponent(), eventNames: ["a"], aggregationProperty: "value" }
    const ratio = definitionFormSchema.safeParse({
      ...emptyDefinition(),
      kind: "ratio",
      name: "r",
      numerator: { ...side, aggregation: "percentile" },
      denominator: { ...side, aggregation: "count" },
    })
    expect(ratio.success).toBe(false)
    expect(ratio.error?.issues.map((issue) => issue.path.join("."))).toContain(
      "numerator.aggregation",
    )
    const outside = definitionFormSchema.safeParse({
      ...emptyDefinition(),
      ...side,
      name: "q",
      aggregation: "percentile",
      quantile: 1,
    })
    expect(outside.error?.issues.map((issue) => issue.path.join("."))).toEqual(["quantile"])
  })

  it("describes a simple definition", () => {
    expect(describeDefinition({ definition: PAID_REVENUE })).toBe(
      "sum of amount over payment_completed by prop:plan, daily",
    )
  })
})

describe("definitionFormSchema", () => {
  const paths = (value: unknown) =>
    definitionFormSchema.safeParse(value).error?.issues.map((issue) => issue.path.join(".")) ?? []

  it("requires a name, events, and a property for sum", () => {
    const value = { ...emptyDefinition(), name: "x", eventNames: ["a"] }
    expect(paths(value)).toEqual([])
    expect(paths({ ...value, name: "" })).toEqual(["name"])
    expect(paths({ ...value, eventNames: [] })).toEqual(["eventNames"])
    expect(paths({ ...value, aggregation: "sum" })).toEqual(["aggregationProperty"])
    expect(paths({ ...value, aggregation: "sum", aggregationProperty: "amount" })).toEqual([])
  })

  it("checks both sides of a ratio", () => {
    expect(paths({ ...emptyDefinition(), name: "x", kind: "ratio" })).toEqual([
      "numerator.eventNames",
      "denominator.eventNames",
    ])
  })
})

describe("definitionFromQuery", () => {
  const range = { from: "2026-07-01", to: "2026-08-01", filters: [] }

  it("prefills revenue, and names what it dropped", () => {
    const query: MetricQuerySearch = {
      ...range,
      route: "revenue",
      timeGrain: "week",
      groupBy: ["prop:plan"],
    }
    const handoff = definitionFromQuery(query)
    if (!handoff.ok) throw new Error(handoff.reason)
    expect(handoff.value).toMatchObject({
      eventNames: ["payment_completed"],
      aggregation: "sum",
      aggregationProperty: "amount",
      groupBy: ["prop:plan"],
      timeGrain: "week",
    })
    expect(handoff.dropped.join(" ")).toContain("date range")
  })

  it("takes event names from an event filter, and keeps the rest as filters", () => {
    const handoff = definitionFromQuery({
      ...range,
      route: "events",
      filters: [
        { terms: [{ dimension: "event_name", op: "in", value: ["a", "b"] }] },
        { terms: [{ dimension: "source", op: "eq", value: "web" }] },
      ],
    })
    if (!handoff.ok) throw new Error(handoff.reason)
    expect(handoff.value.eventNames).toEqual(["a", "b"])
    expect(handoff.value.filters).toHaveLength(1)
  })

  it("drops a cohort grouping and route options by name", () => {
    const handoff = definitionFromQuery({
      ...range,
      route: "page-views",
      includeBots: true,
      groupBy: ["cohort:3fa85f64-5717-4562-b3fc-2c963f66afa6", "source"],
    })
    if (!handoff.ok) throw new Error(handoff.reason)
    expect(handoff.value.groupBy).toEqual(["source"])
    expect(handoff.dropped.join(" ")).toContain("cannot group by cohort")
    expect(handoff.dropped.join(" ")).toContain("includeBots")
  })

  it("makes an ad-hoc ratio a ratio definition", () => {
    const handoff = definitionFromQuery({
      ...range,
      route: "custom",
      events: ["a"],
      aggregation: "ratio",
      denominatorEvents: ["b"],
    })
    if (!handoff.ok) throw new Error(handoff.reason)
    expect(handoff.value.kind).toBe("ratio")
    expect(handoff.value.denominator.eventNames).toEqual(["b"])
  })

  it("refuses what a definition cannot express", () => {
    for (const route of ["users", "retention", "paths"] as const) {
      const handoff = definitionFromQuery({ ...range, route } as MetricQuerySearch)
      expect(handoff.ok).toBe(false)
    }
  })
})

describe("parseFromParameter", () => {
  it("ignores what is not a query", () => {
    expect(parseFromParameter(undefined)).toBeNull()
    expect(parseFromParameter("{nope")).toBeNull()
    expect(parseFromParameter('{"route":"nope"}')).toBeNull()
  })
})
