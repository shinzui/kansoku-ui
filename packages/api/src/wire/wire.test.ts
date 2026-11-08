import { describe, expect, it } from "vitest"

import powerUsers from "./__fixtures__/cohort-power-users.json"
import paidRevenue from "./__fixtures__/definition-paid-revenue.json"
import metricResultFixture from "./__fixtures__/metric-result.json"
import problemFixture from "./__fixtures__/problem.json"
import relayPage from "./__fixtures__/relay-page.json"
import catalogFixture from "./__fixtures__/schema-catalog.json"
import {
  cohort,
  cohortDefinition,
  connectionOf,
  customDefinition,
  health,
  isRatioDefinition,
  metricDefinition,
  metricFilter,
  metricResult,
  problemDetails,
  relayPageError,
  schemaCatalog,
} from "./index"

describe("wire schemas", () => {
  it("parses the documented metric result", () => {
    expect(metricResult.parse(metricResultFixture).points[0]?.value).toBe(42)
  })

  it("rejects a metric point whose value is a string", () => {
    const mutated = { metric: "events", points: [{ bucket: null, group: {}, value: "42" }] }
    expect(metricResult.safeParse(mutated).success).toBe(false)
  })

  it("normalizes an absent bucket to null and keeps null distinct from empty group values", () => {
    const parsed = metricResult.parse({
      metric: "funnel",
      points: [{ group: { a: null, b: "" }, value: 1 }],
    })
    expect(parsed.points[0]).toEqual({ bucket: null, group: { a: null, b: "" }, value: 1 })
  })

  it("parses a problem and rejects one missing its code", () => {
    expect(problemDetails.parse(problemFixture).code).toBe("metric_result_too_large")
    const { code: _code, ...withoutCode } = problemFixture
    expect(problemDetails.safeParse(withoutCode).success).toBe(false)
  })

  it("parses a Relay pagination fault", () => {
    const fault = { code: "invalid_cursor", message: "bad", retryable: false, parameter: "after" }
    expect(relayPageError.parse(fault).parameter).toBe("after")
  })

  it("parses the power_users cohort definition from the guide", () => {
    const parsed = cohortDefinition.parse(powerUsers)
    expect(parsed.conditions?.[1]?.didNot).toBe("subscription_cancelled")
  })

  it("rejects a filter with unknown keys and accepts an OR group", () => {
    expect(metricFilter.safeParse({ dimension: "source", op: "eq", other: 1 }).success).toBe(false)
    const or = { or: [{ dimension: "source", op: "eq", value: "web" }] }
    expect(metricFilter.safeParse(or).success).toBe(true)
  })

  it("parses simple and ratio saved definitions", () => {
    const simple = customDefinition.parse(paidRevenue)
    expect(isRatioDefinition(simple)).toBe(false)
    const ratio = customDefinition.parse({
      name: "paid_share",
      numerator: paidRevenue,
      denominator: { ...paidRevenue, groupBy: [], timeGrain: null },
    })
    expect(isRatioDefinition(ratio)).toBe(true)
  })

  it("keeps a percentile definition's quantile and parses older definitions without one", () => {
    const p75 = metricDefinition.parse({
      ...paidRevenue,
      name: "lcp_p75",
      eventNames: ["web_vital"],
      aggregation: "percentile",
      aggregationProperty: "value",
      quantile: 0.75,
    })
    expect(p75.quantile).toBe(0.75)
    expect(metricDefinition.parse(paidRevenue).quantile).toBeUndefined()
  })

  it("parses a Relay page of cohorts", () => {
    const page = connectionOf(cohort).parse(relayPage)
    expect(page.edges[0]?.node.definition.kind).toBe("static")
  })

  it("parses kansoku's registered event catalog", () => {
    const catalog = schemaCatalog.parse(catalogFixture)
    expect(catalog.events.page_view?.versions.length).toBeGreaterThan(0)
  })

  it("parses health bodies", () => {
    const healthy = { status: "ok", check: "all", failingSince: null }
    expect(health.parse(healthy).status).toBe("ok")
  })
})
