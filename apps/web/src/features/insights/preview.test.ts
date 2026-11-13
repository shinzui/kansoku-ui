import { parseDate } from "@internationalized/date"
import type { JsonObject, MetricResult } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { encodeAnalysis } from "./document"
import { funnelSummary, previewOf, retentionSummary, trendSummary } from "./preview"

const today = parseDate("2026-11-12")
const range = { from: "2026-10-13", to: "2026-11-12" }

function saved(tabKind: string, state: Record<string, unknown>) {
  const encoded = encodeAnalysis({ tabKind, state, range: { preset: "last-30-days" } })
  if (!encoded.ok) throw new Error(encoded.reason)
  return {
    name: "x",
    kind: encoded.kind,
    documentVersion: encoded.documentVersion,
    document: encoded.document as JsonObject,
  }
}

const point = (bucket: string | null, value: number, group: Record<string, string> = {}) => ({
  bucket,
  group,
  value,
})

describe("previewOf", () => {
  it("totals an additive measure over the whole range", () => {
    const plan = previewOf(
      saved("metric", { route: "page-views", ...range, timeGrain: "day", filters: [] }),
      today,
    )
    if (!plan.ok) throw new Error(plan.reason)
    expect(plan.form).toBe("spark")
    expect(plan.total?.timeGrain).toBe("none")
    const summary = plan.summarize(
      { metric: "page_views", points: [point("2026-11-10", 5), point("2026-11-11", 7)] },
      { metric: "page_views", points: [point(null, 1234)] },
    )
    expect(summary).toEqual({ headline: "1,234", caption: "Page views, last 30 days" })
  })

  it("shows unique users as the latest day, never a sum of days", () => {
    const plan = previewOf(
      saved("metric", { route: "users", ...range, timeGrain: "day", filters: [] }),
      today,
    )
    if (!plan.ok) throw new Error(plan.reason)
    expect(plan.total).toBeUndefined()
    const summary = plan.summarize({
      metric: "users",
      points: [point("2026-11-10", 40), point("2026-11-11", 42)],
    })
    expect(summary.headline).toBe("42")
    expect(summary.caption).toBe("Users on 11 Nov")
  })

  it("plans steps for a funnel and a curve for retention", () => {
    const funnel = previewOf(
      saved("funnel", { route: "funnel", ...range, filters: [], steps: ["a", "b"] }),
      today,
    )
    expect(funnel.ok && funnel.form).toBe("steps")
    const retention = previewOf(
      saved("retention", {
        route: "retention",
        ...range,
        timeGrain: "day",
        filters: [],
        days: [1, 7],
      }),
      today,
    )
    expect(retention.ok && retention.form).toBe("curve")
  })

  it("starts a weekly retention preview on a Monday", () => {
    const plan = previewOf(
      saved("retention", {
        route: "retention",
        ...range,
        timeGrain: "day",
        filters: [],
        period: "week",
        days: [1, 2, 3],
      }),
      today,
    )
    // The last 30 days from 2026-11-12 start on Tuesday 13 Oct; its week starts Monday 12 Oct.
    expect(plan.ok && plan.query.from.toString()).toBe("2026-10-12")
  })

  it("explains an analysis it cannot read", () => {
    const plan = previewOf(
      {
        ...saved("funnel", { route: "funnel", ...range, filters: [], steps: ["a"] }),
        documentVersion: 9,
      },
      today,
    )
    expect(plan.ok).toBe(false)
  })
})

describe("trendSummary", () => {
  it("names the largest group of a grouped total", () => {
    const query = {
      route: "events",
      from: today,
      to: today,
      filters: [],
      groupBy: ["prop:plan"],
    } as never
    const total: MetricResult = {
      metric: "events",
      points: [point(null, 10, { "prop:plan": "free" }), point(null, 30, { "prop:plan": "pro" })],
    }
    expect(
      trendSummary(query, { preset: "last-7-days" }, { metric: "events", points: [] }, total),
    ).toEqual({
      headline: "30",
      caption: "Events · pro, last 7 days",
    })
  })
})

describe("funnelSummary", () => {
  it("is the last step over the first", () => {
    const result: MetricResult = {
      metric: "funnel",
      points: [
        point(null, 200, { index: "1", step: "a" }),
        point(null, 80, { index: "2", step: "b" }),
        point(null, 50, { index: "3", step: "c" }),
      ],
    }
    expect(funnelSummary(result)).toEqual({ headline: "25.0%", caption: "converted over 3 steps" })
  })

  it("has no conversion when nobody entered", () => {
    const result: MetricResult = {
      metric: "funnel",
      points: [
        point(null, 0, { index: "1", step: "a" }),
        point(null, 0, { index: "2", step: "b" }),
      ],
    }
    expect(funnelSummary(result).headline).toBe("—")
  })
})

describe("retentionSummary", () => {
  it("weights cohorts by size at the first offset of a week or more", () => {
    const cell = (cohort: string, offset: number, value: number) =>
      point(null, value, { cohort, offset: String(offset) })
    const result: MetricResult = {
      metric: "retention",
      points: [
        cell("2026-11-01", 0, 100),
        cell("2026-11-01", 1, 50),
        cell("2026-11-01", 7, 10),
        cell("2026-11-02", 0, 900),
        cell("2026-11-02", 1, 450),
        cell("2026-11-02", 7, 290),
      ],
    }
    // (10 + 290) / (100 + 900), not the mean of 10% and 32.2%.
    expect(retentionSummary(result)).toEqual({ headline: "30.0%", caption: "back after 7 days" })
    // Weekly: the first period, (50 + 450) / 1000.
    expect(retentionSummary(result, "week")).toEqual({
      headline: "50.0%",
      caption: "back after 1 week",
    })
  })
})
