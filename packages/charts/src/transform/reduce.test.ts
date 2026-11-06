import type { MetricResult } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { weightedReduce, weightedReduceByGroup } from "./reduce"

const result = (
  points: [bucket: string | null, value: number, group?: string][],
): MetricResult => ({
  metric: "sessions",
  points: points.map(([bucket, value, group]) => ({
    bucket,
    group: (group === undefined ? {} : { route: group }) as Record<string, string>,
    value,
  })),
})

describe("weightedReduce", () => {
  it("weights each bucket's rate by its denominator", () => {
    // 1 of 10 bounced on a quiet day, 50 of 100 on a busy one: 51 of 110 over the range.
    const rate = result([
      ["2026-10-01", 0.1],
      ["2026-10-02", 0.5],
    ])
    const sessions = result([
      ["2026-10-01", 10],
      ["2026-10-02", 100],
    ])
    expect(weightedReduce(rate, sessions)).toBeCloseTo(51 / 110)
  })

  it("ignores a bucket only one answer has", () => {
    const rate = result([
      ["2026-10-01", 0.2],
      ["2026-10-02", 0.9],
    ])
    const sessions = result([["2026-10-01", 40]])
    expect(weightedReduce(rate, sessions)).toBeCloseTo(0.2)
  })

  it("is null without any weight", () => {
    expect(weightedReduce(result([["2026-10-01", 0.4]]), result([["2026-10-01", 0]]))).toBeNull()
    expect(weightedReduce(result([]), result([]))).toBeNull()
  })

  it("joins on group as well as bucket", () => {
    const rate = result([
      ["2026-10-01", 1, "/a"],
      ["2026-10-01", 0, "/b"],
    ])
    const sessions = result([
      ["2026-10-01", 3, "/a"],
      ["2026-10-01", 1, "/b"],
    ])
    expect(weightedReduce(rate, sessions)).toBeCloseTo(0.75)
  })
})

describe("weightedReduceByGroup", () => {
  it("reduces each group to one unbucketed point, leaving weightless groups absent", () => {
    const rate = result([
      ["2026-10-01", 0.5, "/a"],
      ["2026-10-02", 0.25, "/a"],
      ["2026-10-01", 0.3, "/b"],
    ])
    const sessions = result([
      ["2026-10-01", 2, "/a"],
      ["2026-10-02", 6, "/a"],
      ["2026-10-01", 0, "/b"],
    ])
    const reduced = weightedReduceByGroup(rate, sessions)
    expect(reduced.points).toHaveLength(1)
    expect(reduced.points[0]?.bucket).toBeNull()
    expect(reduced.points[0]?.group).toEqual({ route: "/a" })
    expect(reduced.points[0]?.value).toBeCloseTo((0.5 * 2 + 0.25 * 6) / 8)
  })
})
