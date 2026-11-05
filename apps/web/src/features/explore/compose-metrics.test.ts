import { parseDate } from "@internationalized/date"
import type { MetricQuery } from "@kansoku-ui/api"
import { describe, expect, it, vi } from "vitest"

import {
  firstDistinctVariant,
  labelOfVariant,
  resolveMetricParts,
  variantQuery,
  whyNoComposition,
  whyNotVariant,
} from "./compose-metrics"
import type { MetricVariant } from "./composition"
import type { MetricTabState } from "./search"

vi.mock("@/server/kansoku", () => ({}))
vi.mock("@/lib/connection", () => ({ useConnection: () => ({ active: { id: "default" } }) }))

const state = (fields: object = {}) =>
  ({
    route: "sessions",
    from: "2026-07-01",
    to: "2026-07-31",
    timeGrain: "day",
    filters: [],
    ...fields,
  }) as MetricTabState
const query: MetricQuery = {
  route: "sessions",
  from: parseDate("2026-07-01"),
  to: parseDate("2026-07-31"),
  timeGrain: "day",
  groupBy: ["channel"],
  filters: [{ terms: [{ dimension: "source", op: "eq", value: "web" }] }],
}
const variant = (fields: object) => fields as MetricVariant

describe("a part's name", () => {
  it("says the measure rather than the route when it is not the default", () => {
    expect(labelOfVariant({ route: "sessions" })).toBe("Sessions")
    expect(labelOfVariant({ route: "sessions", measure: "count" })).toBe("Sessions")
    expect(labelOfVariant({ route: "sessions", measure: "bounce_rate" })).toBe("Bounce rate")
  })

  it("carries what else tells two parts apart", () => {
    expect(labelOfVariant({ route: "users", window: "rolling7" })).toBe("Users (Rolling 7 days)")
    expect(labelOfVariant({ route: "page-views", includeBots: true })).toBe(
      "Page views (with bots)",
    )
  })
})

describe("an added metric's query", () => {
  it("inherits the tab's range, grain, grouping, and filters", () => {
    const added = variantQuery(query, variant({ route: "events" }))
    expect(added.route).toBe("events")
    expect(added.from.toString()).toBe("2026-07-01")
    expect(added.to.toString()).toBe("2026-07-31")
    expect(added.timeGrain).toBe("day")
    expect(added.groupBy).toEqual(["channel"])
    expect(added.filters).toEqual(query.filters)
  })

  it("resolves the base first, with each part's own units and reduction", () => {
    const parts = resolveMetricParts({
      compose: { by: "metrics", metrics: [{ route: "sessions", measure: "bounce_rate" }] },
      query,
    })
    expect(parts.map((part) => [part.id, part.label, part.valueKind, part.reduction])).toEqual([
      ["base", "Sessions", "count", "sum"],
      ["metric-0", "Bounce rate", "ratio", "average"],
    ])
  })
})

describe("what can be added", () => {
  it("refuses a tab whose metric cannot take another beside it", () => {
    expect(whyNoComposition(state({ route: "stickiness" }))).toMatch(/several series/)
    expect(whyNoComposition(state({ route: "lifecycle" }))).toMatch(/several series/)
    expect(whyNoComposition(state({ route: "conversion" }))).toMatch(/no time buckets/)
    expect(whyNoComposition(state())).toBeNull()
  })

  it("refuses a variant the grain cannot draw", () => {
    const weekly = state({ timeGrain: "week" })
    expect(whyNotVariant(weekly, variant({ route: "users", window: "rolling7" }), [])).toMatch(
      /week grain/,
    )
    expect(whyNotVariant(weekly, variant({ route: "users" }), [])).toBeNull()
  })

  it("refuses a variant already on the chart, whichever part it is", () => {
    const bounce = variant({ route: "sessions", measure: "bounce_rate" })
    expect(whyNotVariant(state(), variant({ route: "sessions" }), [])).toMatch(/already/)
    expect(whyNotVariant(state(), bounce, [bounce])).toMatch(/already/)
    expect(whyNotVariant(state(), bounce, [])).toBeNull()
  })

  it("lands on a route's first form that differs, so its options can be reached", () => {
    expect(firstDistinctVariant(state(), "sessions", [])).toEqual({
      route: "sessions",
      measure: "bounce_rate",
    })
    expect(firstDistinctVariant(state(), "events", [])).toEqual({ route: "events" })
    const bounce = variant({ route: "sessions", measure: "bounce_rate" })
    expect(firstDistinctVariant(state(), "sessions", [bounce])).toEqual({
      route: "sessions",
      measure: "average_duration_seconds",
    })
  })
})
