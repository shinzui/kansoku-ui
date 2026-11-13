import { metricResult, type MetricResult } from "@kansoku-ui/api"
import { fixture } from "@kansoku-ui/testing"
import { describe, expect, it } from "vitest"

import { toFlow } from "./flow"
import { toFunnelSteps } from "./funnel"
import {
  cohortLabel,
  offsetLabel,
  pooledCurve,
  retentionSentence,
  toRetentionMatrix,
  toRetentionSummary,
  toRetentionTrend,
  weightedCurve,
} from "./retention"
import { seriesKeys, toSeries } from "./series"
import { toVariantSeries } from "./variants"

const load = (name: string) => metricResult.parse(fixture(name))

const twoGroups: MetricResult = {
  metric: "events",
  points: [
    { bucket: "2026-07-01", group: { source: "web" }, value: 10 },
    { bucket: "2026-07-02", group: { source: "web" }, value: 20 },
    { bucket: "2026-07-01", group: { source: "app" }, value: 5 },
  ],
}

describe("toSeries", () => {
  it("makes absent buckets gaps by default and zeros when asked, never a neighbour's value", () => {
    const gaps = toSeries(twoGroups)
    expect(gaps.map((series) => series.key)).toEqual(["web", "app"])
    expect(gaps[1]?.points.map((point) => point.value)).toEqual([5, null])
    const zeros = toSeries(twoGroups, { fillMissing: "zero" })
    expect(zeros[1]?.points.map((point) => point.value)).toEqual([5, 0])
  })

  it.each([
    ["day", ["2026-07-30", "2026-08-02"], ["2026-07-30", "2026-07-31", "2026-08-01", "2026-08-02"]],
    ["week", ["2026-07-06", "2026-07-20"], ["2026-07-06", "2026-07-13", "2026-07-20"]],
    ["month", ["2026-01-01", "2026-03-01"], ["2026-01-01", "2026-02-01", "2026-03-01"]],
    [
      "hour",
      ["2026-07-01 22:00:00", "2026-07-02 00:00:00"],
      ["2026-07-01 22:00:00", "2026-07-01 23:00:00", "2026-07-02 00:00:00"],
    ],
  ] as const)("gives a %s nobody answered for a gap of its own", (grain, present, expected) => {
    const result: MetricResult = {
      metric: "events",
      points: present.map((bucket) => ({ bucket, group: {}, value: 3 })),
    }
    const [series] = toSeries(result, { grain })
    expect(series?.points.map((point) => point.bucket)).toEqual(expected)
    expect(series?.points.map((point) => point.value)).toEqual(
      expected.map((bucket) => (present.some((one) => one === bucket) ? 3 : null)),
    )
  })

  it("adds no bucket without a grain, and keeps an all-time bucket first", () => {
    const result: MetricResult = {
      metric: "events",
      points: [
        { bucket: "2026-07-03", group: {}, value: 1 },
        { bucket: "2026-07-01", group: {}, value: 2 },
        { bucket: null, group: {}, value: 3 },
      ],
    }
    expect(toSeries(result)[0]?.points.map((point) => point.bucket)).toEqual([
      null,
      "2026-07-01",
      "2026-07-03",
    ])
  })

  it("sorts buckets by time, whatever order they arrive in", () => {
    const shuffled = { ...twoGroups, points: twoGroups.points.toReversed() }
    const [web] = toSeries(shuffled)
    expect(web?.points.map((point) => point.bucket)).toEqual(["2026-07-01", "2026-07-02"])
  })

  it("keeps null, empty, and the literal other as three series", () => {
    const result: MetricResult = {
      metric: "events",
      points: [
        { bucket: null, group: { "prop:plan": null }, value: 1 },
        { bucket: null, group: { "prop:plan": "" }, value: 2 },
        { bucket: null, group: { "prop:plan": "other" }, value: 3 },
      ],
    }
    expect(toSeries(result).map((series) => series.label)).toEqual([
      "other",
      "(empty)",
      "(missing)",
    ])
  })

  it("folds past top N into one series summed per bucket", () => {
    const points = ["a", "b", "c", "d"].flatMap((source, index) => [
      { bucket: "2026-07-01", group: { source }, value: 40 - index },
      { bucket: "2026-07-02", group: { source }, value: 1 },
    ])
    const series = toSeries({ metric: "events", points }, { topN: 2 })
    expect(series.map((one) => one.label)).toEqual(["a", "b", "(other)"])
    expect(series[2]?.points.map((point) => point.value)).toEqual([38 + 37, 2])
  })

  it("does not fold when top N is null, and labels the fold on request", () => {
    const points = ["a", "b", "c"].map((source) => ({
      bucket: null,
      group: { source },
      value: 1,
    }))
    expect(toSeries({ metric: "x", points }, { topN: null })).toHaveLength(3)
    expect(toSeries({ metric: "x", points }, { topN: 1, otherLabel: "rest" }).at(-1)?.label).toBe(
      "rest",
    )
  })

  it("keeps a literal other series apart from the fold", () => {
    const points = ["a", "other", "b"].map((source, index) => ({
      bucket: null,
      group: { source },
      value: 10 - index,
    }))
    const labels = toSeries({ metric: "x", points }, { topN: 2 }).map((series) => series.label)
    expect(labels).toEqual(["a", "other", "(other)"])
  })

  it("names an ungrouped series after the metric", () => {
    const [series] = toSeries(load("events"))
    expect(series?.label).toBe("events")
    expect(seriesKeys(load("events"))).toEqual(["value"])
  })

  it("parses hour buckets as UTC instants", () => {
    const result: MetricResult = {
      metric: "events",
      points: [{ bucket: "2026-07-01 13:00:00", group: {}, value: 1 }],
    }
    expect(toSeries(result)[0]?.points[0]?.date?.toISOString()).toBe("2026-07-01T13:00:00.000Z")
  })

  it("keys two dimensions together and treats a measure as a series", () => {
    expect(new Set(seriesKeys(load("stickiness")))).toEqual(
      new Set(["daily_active", "rolling30_active", "ratio"]),
    )
    expect(seriesKeys(load("events.grouped2"))[0]).toContain(" · ")
  })
})

describe("toRetentionMatrix", () => {
  it("leaves every absent offset blank and computes shares of offset zero", () => {
    const result = load("retention")
    const [matrix] = toRetentionMatrix(result)
    if (!matrix) throw new Error("no matrix")
    const absent = matrix.cells.filter((cell) => cell.value === null).length
    expect(absent).toBe(matrix.cohorts.length * matrix.offsets.length - result.points.length)
    expect(absent).toBeGreaterThan(0)
    expect(matrix.offsets).toEqual([0, 1, 7, 14])
    const first = matrix.cells[0]
    expect(first).toMatchObject({ offset: 0, ratio: 1 })
    const late = matrix.cells.at(-1)
    expect(late?.value).toBeNull()
    expect(late?.ratio).toBeNull()
  })
})

describe("weightedCurve", () => {
  const cell = (cohort: string, offset: number, value: number) => ({
    bucket: null,
    group: { cohort, offset: String(offset) },
    value,
  })
  // A large cohort retaining 10% and a small one retaining 50%; the small one lacks offset 7.
  const result = {
    metric: "retention",
    points: [
      cell("2026-07-01", 0, 1000),
      cell("2026-07-01", 1, 100),
      cell("2026-07-01", 7, 50),
      cell("2026-07-02", 0, 10),
      cell("2026-07-02", 1, 5),
    ],
  }

  it("weights by size, where a plain mean of ratios would say 30%", () => {
    const [matrix] = toRetentionMatrix(result)
    if (!matrix) throw new Error("no matrix")
    const curve = weightedCurve(matrix)
    expect(curve[1]).toEqual({ offset: 1, value: 105, size: 1010, ratio: 105 / 1010 })
  })

  it("keeps a cohort that lacks an offset out of that offset's denominator", () => {
    const [matrix] = toRetentionMatrix(result)
    if (!matrix) throw new Error("no matrix")
    expect(weightedCurve(matrix)[2]).toEqual({ offset: 7, value: 50, size: 1000, ratio: 0.05 })
  })

  it("makes offset zero the total size at a ratio of one", () => {
    const [matrix] = toRetentionMatrix(result)
    if (!matrix) throw new Error("no matrix")
    expect(weightedCurve(matrix)[0]).toEqual({ offset: 0, value: 1010, size: 1010, ratio: 1 })
  })

  it("leaves out an offset no cohort has", () => {
    const [matrix] = toRetentionMatrix(result)
    if (!matrix) throw new Error("no matrix")
    expect(weightedCurve(matrix).map((point) => point.offset)).toEqual([0, 1, 7])
  })

  it("carries the weighted row on every matrix, without a source point", () => {
    const [matrix] = toRetentionMatrix(result)
    expect(matrix?.summary.map((one) => one.cohort)).toEqual(["Average", "Average", "Average"])
    expect(matrix?.summary[1]).toMatchObject({ value: 105, size: 1010, point: null })
  })

  it("pools several matrices by counts, not by their ratios", () => {
    const matrices = toRetentionMatrix({
      metric: "retention",
      points: result.points.flatMap((point, index) => [
        { ...point, group: { ...point.group, source: index < 3 ? "web" : "app" } },
      ]),
    })
    expect(matrices).toHaveLength(2)
    expect(pooledCurve(matrices)[1]).toEqual({
      offset: 1,
      value: 105,
      size: 1010,
      ratio: 105 / 1010,
    })
  })
})

describe("toRetentionTrend", () => {
  it("draws one series per non-zero offset, each ending where it becomes immature", () => {
    const rows = toRetentionTrend(load("retention"))
    const series = [...new Set(rows.map((row) => row.series))]
    expect(series).toEqual(["Day 1", "Day 7", "Day 14"])
    const lastOf = (name: string) => rows.filter((row) => row.series === name).at(-1)?.cohort
    expect(lastOf("Day 14")).toBe("2026-07-16")
    expect(lastOf("Day 1")).toBe("2026-07-29")
  })

  it("draws one series per segment at the requested offset", () => {
    const result = load("retention.grouped")
    const rows = toRetentionTrend(result, { offset: 7 })
    expect(new Set(rows.map((row) => row.offset))).toEqual(new Set([7]))
    const segments = new Set(result.points.map((point) => point.group.source))
    expect(new Set(rows.map((row) => row.series))).toEqual(segments)
  })

  it("falls back to the smallest non-zero offset for a grouped answer", () => {
    const result = load("retention.grouped")
    expect(new Set(toRetentionTrend(result).map((row) => row.offset))).toEqual(new Set([1]))
    expect(new Set(toRetentionTrend(result, { offset: 99 }).map((row) => row.offset))).toEqual(
      new Set([1]),
    )
  })

  it("breaks a line at a day nobody first appeared on, even with no cohort that day", () => {
    const point = (cohort: string, offset: number, value: number) => ({
      bucket: null,
      group: { cohort, offset: String(offset) },
      value,
    })
    const rows = toRetentionTrend({
      metric: "retention",
      points: [
        point("2026-07-01", 0, 10),
        point("2026-07-01", 1, 5),
        // Nobody first appeared on 2026-07-02, so the answer has no such cohort at all.
        point("2026-07-03", 0, 10),
        point("2026-07-03", 1, 2),
      ],
    })
    expect(rows.map((row) => [row.cohort, row.ratio])).toEqual([
      ["2026-07-01", 0.5],
      ["2026-07-02", null],
      ["2026-07-03", 0.2],
    ])
  })

  it("breaks a line at a day with no answer, without inventing a value", () => {
    const point = (cohort: string, offset: number, value: number) => ({
      bucket: null,
      group: { cohort, offset: String(offset), source: "web" },
      value,
    })
    const rows = toRetentionTrend({
      metric: "retention",
      points: [
        point("2026-07-01", 0, 10),
        point("2026-07-01", 1, 5),
        point("2026-07-02", 0, 10),
        point("2026-07-03", 0, 10),
        point("2026-07-03", 1, 2),
      ],
    })
    expect(rows.map((row) => row.ratio)).toEqual([0.5, null, 0.2])
  })
})

describe("toFunnelSteps", () => {
  it("orders steps and computes conversion from the previous and the first", () => {
    const [funnel] = toFunnelSteps(load("funnel"))
    const steps = funnel?.steps ?? []
    expect(steps.map((step) => step.index)).toEqual([1, 2, 3])
    expect(steps[0]?.fromPrevious).toBe(1)
    expect(steps[1]?.fromPrevious).toBeCloseTo((steps[1]?.reached ?? 0) / (steps[0]?.reached ?? 1))
    expect(steps[2]?.fromFirst).toBeCloseTo((steps[2]?.reached ?? 0) / (steps[0]?.reached ?? 1))
  })

  it("makes one funnel per group or variant", () => {
    expect(toFunnelSteps(load("funnel.grouped")).length).toBe(4)
    expect(toFunnelSteps(load("experiments-funnel")).map((funnel) => funnel.group)).toEqual([
      "control",
      "treatment",
    ])
  })

  it("attaches timings and keeps entries aside", () => {
    const [timing] = toFunnelSteps(load("funnel.timing"))
    expect(timing?.steps[0]?.reached).toBeNull()
    expect(timing?.steps[0]?.p50Seconds).toBeGreaterThan(0)
    const [totals] = toFunnelSteps(load("funnel.totals"))
    expect(totals?.entries).toBeGreaterThan(0)
    expect(totals?.steps).toHaveLength(2)
  })
})

describe("toFlow", () => {
  it("has one node per distinct step and name, including terminals", () => {
    const result = load("paths")
    const { nodes, links } = toFlow(result)
    const expected = new Set(
      result.points.flatMap(({ group }) => {
        const step = Number(group.step)
        return [`${step - 1}:${group.from}`, `${step}:${group.to}`]
      }),
    )
    expect(new Set(nodes.map((node) => node.id))).toEqual(expected)
    expect(links).toHaveLength(result.points.length)
    expect(nodes.filter((node) => node.terminal).map((node) => node.name)).toContain("(other)")
  })

  it("flows forward only, so the graph is acyclic", () => {
    const { links } = toFlow(load("paths"))
    for (const link of links) {
      expect(Number(link.source.split(":")[0])).toBeLessThan(Number(link.target.split(":")[0]))
    }
  })
})

describe("toVariantSeries", () => {
  it("recognizes the three experiment answers", () => {
    expect(toVariantSeries(load("experiments"))).toMatchObject({
      shape: "exposures",
      variants: ["control", "treatment"],
    })
    const conversion = toVariantSeries(load("experiments-conversion"))
    if (conversion.shape !== "conversion") throw new Error("expected conversion")
    expect(conversion.rows.map((row) => row.variant)).toEqual(["control", "treatment"])
    expect(conversion.rows[0]?.rate).toBeCloseTo(
      (conversion.rows[0]?.converted ?? 0) / (conversion.rows[0]?.exposed ?? 1),
      3,
    )
    expect(toVariantSeries(load("experiments-funnel")).shape).toBe("funnel")
  })
})

describe("cohort analysis summaries (EP-36)", () => {
  it("labels offsets and cohorts by period", () => {
    expect(offsetLabel(0, "week")).toBe("W0")
    expect(offsetLabel(3, "month")).toBe("M3")
    expect(offsetLabel(1)).toBe("D1")
    expect(cohortLabel("2026-09-07", "week")).toBe("7 Sep")
    expect(cohortLabel("2026-09-01", "month")).toBe("Sep 2026")
  })

  it("summarises the weekly fixture by people, cohorts and weighted periods", () => {
    const result = load("retention.weekly")
    const summary = toRetentionSummary(result, "week")
    const sizes = result.points.filter((point) => point.group.offset === "0")
    expect(summary.people).toBe(sizes.reduce((sum, point) => sum + point.value, 0))
    expect(summary.cohorts).toBe(new Set(result.points.map((point) => point.group.cohort)).size)
    expect(summary.first?.offset).toBe(1)
    const offsets = result.points.map((point) => Number(point.group.offset))
    expect(summary.latest?.offset).toBe(Math.max(...offsets))
    const at = (offset: number) => {
      const retained = result.points.filter((point) => point.group.offset === String(offset))
      const cohorts = new Set(retained.map((point) => point.group.cohort))
      const size = sizes
        .filter((point) => cohorts.has(point.group.cohort))
        .reduce((sum, point) => sum + point.value, 0)
      return retained.reduce((sum, point) => sum + point.value, 0) / size
    }
    expect(summary.first?.ratio).toBeCloseTo(at(1), 10)
    expect(summary.latest?.ratio).toBeCloseTo(at(summary.latest?.offset ?? 0), 10)
  })

  it("says it in one sentence", () => {
    const point = (cohort: string, offset: number, value: number) => ({
      bucket: null,
      group: { cohort, offset: String(offset) },
      value,
    })
    const cohorts = ["2026-09-07", "2026-09-14"]
    const result = {
      metric: "retention",
      points: cohorts.flatMap((cohort, index) => [
        point(cohort, 0, index === 0 ? 400 : 220),
        ...[1, 2, 3, 4, 5, 6, 7].map((offset) =>
          point(cohort, offset, index === 0 ? 100 - offset * 4 : 30 - offset),
        ),
      ]),
    }
    const summary = toRetentionSummary(result, "week")
    // Week 1: (96 + 29) / 620 = 20.2%; week 4: (84 + 26) / 620 = 17.7%.
    expect(retentionSentence(summary)).toBe(
      "620 people in 2 weekly cohorts. Average retention: week 1 20.2%, week 4 17.7%.",
    )
    const young = toRetentionSummary(
      { metric: "retention", points: [point("2026-09-07", 0, 5)] },
      "month",
    )
    expect(retentionSentence(young)).toBe(
      "5 people in 1 monthly cohort. No cohort has reached month 1 yet.",
    )
  })
})
