import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import type { MetricQuery } from "./model"
import { isAdditiveAcrossGroups, type Reduction, reductionOf } from "./reduction"

const common = { from: parseDate("2026-07-01"), to: parseDate("2026-07-31"), filters: [] }
const query = (fields: object) => ({ ...common, ...fields }) as unknown as MetricQuery

const CASES: [name: string, fields: object, reduction: Reduction, additive: boolean][] = [
  ["events", { route: "events" }, "sum", true],
  ["page views", { route: "page-views" }, "sum", true],
  ["revenue", { route: "revenue" }, "sum", true],
  ["sessions by default", { route: "sessions" }, "sum", true],
  ["session count", { route: "sessions", measure: "count" }, "sum", true],
  ["bounce rate", { route: "sessions", measure: "bounce_rate" }, "average", false],
  ["duration", { route: "sessions", measure: "average_duration_seconds" }, "average", false],
  ["acquisition by default", { route: "acquisition" }, "sum", true],
  ["acquisition sessions", { route: "acquisition", measure: "sessions" }, "sum", true],
  ["acquisition users", { route: "acquisition", measure: "users" }, "average", false],
  ["users by default", { route: "users" }, "average", false],
  ["calendar users", { route: "users", window: "calendar" }, "average", false],
  ["rolling 7 users", { route: "users", window: "rolling7" }, "last", false],
  ["rolling 30 users", { route: "users", window: "rolling30" }, "last", false],
  ["organizations", { route: "organizations" }, "average", false],
  ["feature adoption", { route: "feature-adoption" }, "average", false],
  ["stickiness", { route: "stickiness" }, "average", false],
  ["lifecycle", { route: "lifecycle" }, "average", false],
  ["ad-hoc count", { route: "custom", aggregation: "count" }, "sum", true],
  ["ad-hoc sum", { route: "custom", aggregation: "sum" }, "sum", true],
  ["ad-hoc unique count", { route: "custom", aggregation: "unique_count" }, "average", false],
  ["ad-hoc average", { route: "custom", aggregation: "average" }, "average", false],
  ["ad-hoc ratio", { route: "custom", aggregation: "ratio" }, "average", false],
  ["a saved metric", { route: "custom", metric: "paid_revenue" }, "average", false],
]

describe("reductionOf", () => {
  it.each(CASES)("%s", (_name, fields, reduction, additive) => {
    expect(reductionOf(query(fields))).toBe(reduction)
    expect(isAdditiveAcrossGroups(query(fields))).toBe(additive)
  })
})
