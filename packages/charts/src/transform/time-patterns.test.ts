import { metricResult, type MetricResult } from "@kansoku-ui/api"
import { fixture } from "@kansoku-ui/testing"
import { describe, expect, it } from "vitest"

import { supportedKinds } from "../kinds"
import { toSeries } from "./series"
import { grainOf, toBump, toCalendar, toPunchcard, toSlope } from "./time-patterns"

const load = (name: string) => metricResult.parse(fixture(name))
const series = (points: [string, string, number][]): MetricResult => ({
  metric: "events",
  points: points.map(([bucket, source, value]) => ({ bucket, group: { source }, value })),
})

describe("grainOf", () => {
  it("prefers the query, and otherwise reads the buckets", () => {
    expect(grainOf(load("events.hourly"))).toBe("hour")
    expect(grainOf(load("events"))).toBe("day")
    const query = { timeGrain: "week" } as Parameters<typeof grainOf>[1]
    expect(grainOf(load("events"), query)).toBe("week")
    const weekly: MetricResult = {
      metric: "x",
      points: [
        { bucket: "2026-07-06", group: {}, value: 1 },
        { bucket: "2026-07-13", group: {}, value: 1 },
      ],
    }
    expect(grainOf(weekly)).toBe("week")
    expect(grainOf({ metric: "x", points: [] })).toBeUndefined()
  })
})

describe("toCalendar", () => {
  it("places a day by its Monday and its weekday, Monday first", () => {
    const { rows } = toCalendar({
      metric: "x",
      points: [
        { bucket: "2026-07-13", group: {}, value: 1 }, // A Monday.
        { bucket: "2026-07-19", group: {}, value: 2 }, // Its Sunday.
      ],
    })
    expect(rows[0]).toMatchObject({ week: "2026-07-13", weekday: 0, weekdayLabel: "Mon" })
    expect(rows[1]).toMatchObject({ week: "2026-07-13", weekday: 6, weekdayLabel: "Sun" })
  })

  it("keeps a week with no data as a column, and an absent day as no cell", () => {
    const { rows, weeks } = toCalendar({
      metric: "x",
      points: [
        { bucket: "2026-07-01", group: {}, value: 1 },
        { bucket: "2026-07-22", group: {}, value: 1 },
      ],
    })
    expect(weeks).toEqual(["2026-06-29", "2026-07-06", "2026-07-13", "2026-07-20"])
    expect(rows).toHaveLength(2)
  })

  it("spans the query's range when given one, empty weeks included", () => {
    const { rows, weeks } = toCalendar(
      { metric: "x", points: [{ bucket: "2026-07-08", group: {}, value: 2 }] },
      { from: "2026-07-01", to: "2026-07-20" },
    )
    expect(weeks).toEqual(["2026-06-29", "2026-07-06", "2026-07-13"])
    expect(rows).toHaveLength(1)
  })

  it("shades by the share of the darkest day", () => {
    const { rows, maximum } = toCalendar({
      metric: "x",
      points: [
        { bucket: "2026-07-01", group: {}, value: 100 },
        { bucket: "2026-07-02", group: {}, value: 0 },
      ],
    })
    expect(maximum).toBe(100)
    expect(rows.map((row) => row.level)).toEqual(["9", "0"])
  })
})

describe("toPunchcard", () => {
  const twoMondays: MetricResult = {
    metric: "x",
    points: [
      { bucket: "2026-07-06 09:00:00", group: {}, value: 10 },
      { bucket: "2026-07-13 09:00:00", group: {}, value: 30 },
      { bucket: "2026-07-13 10:00:00", group: {}, value: 5 },
    ],
  }
  const nine = (rows: ReturnType<typeof toPunchcard>["rows"]) =>
    rows.find((row) => row.hourLabel === "09")

  it("sums a slot across weeks for an additive metric", () => {
    const { rows, weeks } = toPunchcard(twoMondays, "sum")
    expect(nine(rows)).toMatchObject({ weekdayLabel: "Mon", value: 40, count: 2 })
    expect(weeks).toBe(2)
  })

  it("averages a slot for any other, over the hours observed", () => {
    const { rows } = toPunchcard(twoMondays, "average")
    expect(nine(rows)?.value).toBe(20)
    expect(rows.find((row) => row.hourLabel === "10")?.value).toBe(5)
  })

  it("leaves an hour with no bucket out", () => {
    expect(toPunchcard(twoMondays, "sum").rows).toHaveLength(2)
  })
})

describe("toBump", () => {
  it("ranks each bucket from 1 by value, breaking ties by key", () => {
    const rows = toBump(
      toSeries(
        series([
          ["2026-07-01", "a", 5],
          ["2026-07-01", "b", 5],
          ["2026-07-01", "c", 9],
          ["2026-07-02", "a", 9],
          ["2026-07-02", "b", 1],
          ["2026-07-02", "c", 2],
        ]),
      ),
    )
    const on = (bucket: string) =>
      rows.filter((row) => row.bucket === bucket).map((row) => [row.rank, row.label])
    expect(on("2026-07-01")).toEqual([
      [1, "c"],
      [2, "a"],
      [3, "b"],
    ])
    expect(on("2026-07-02")).toEqual([
      [1, "a"],
      [2, "c"],
      [3, "b"],
    ])
  })

  it("gives a group with no value no row, and lets others move up", () => {
    const rows = toBump(
      toSeries(
        series([
          ["2026-07-01", "a", 9],
          ["2026-07-01", "b", 5],
          ["2026-07-02", "b", 5],
        ]),
      ),
    )
    expect(rows.filter((row) => row.label === "a")).toHaveLength(1)
    expect(rows.find((row) => row.label === "b" && row.bucket === "2026-07-02")?.rank).toBe(1)
  })

  it("leaves the fold out, because it is not a group", () => {
    const points: [string, string, number][] = ["a", "b", "c"].map((source, index) => [
      "2026-07-01",
      source,
      index + 1,
    ])
    const rows = toBump(toSeries(series(points), { topN: 1 }))
    expect(rows.map((row) => row.label)).toEqual(["c"])
  })
})

describe("toSlope", () => {
  it("reduces both periods and joins them by group", () => {
    const rows = toSlope(load("events.grouped"), load("events.grouped.previous"), "sum")
    const web = rows.find((row) => row.label === "web")
    const sum = (name: string) =>
      load(name)
        .points.filter((point) => point.group.source === "web")
        .reduce((total, point) => total + point.value, 0)
    expect(web?.current).toBe(sum("events.grouped"))
    expect(web?.previous).toBe(sum("events.grouped.previous"))
    expect(web?.delta).toBe((web?.current ?? 0) - (web?.previous ?? 0))
    expect(web?.change).toBeCloseTo((web?.delta ?? 0) / (web?.previous ?? 1))
  })

  it("marks a group only one period has, rather than calling it zero", () => {
    const now = series([["2026-07-01", "new", 3]])
    const before = series([["2026-06-01", "gone", 3]])
    const rows = toSlope(now, before, "sum")
    const on = (label: string) => rows.find((row) => row.label === label)
    expect(on("new")).toMatchObject({ previous: null, current: 3, delta: null, change: null })
    expect(on("gone")).toMatchObject({ previous: 3, current: null, delta: null, change: null })
  })

  it("has no change to report from zero", () => {
    const rows = toSlope(series([["2026-07-01", "a", 3]]), series([["2026-06-01", "a", 0]]), "sum")
    expect(rows[0]).toMatchObject({ delta: 3, change: null })
  })

  it("keeps the groups largest in either period", () => {
    const now = series([
      ["2026-07-01", "big-now", 9],
      ["2026-07-01", "small", 1],
      ["2026-07-01", "big-before", 2],
    ])
    const before = series([
      ["2026-06-01", "big-now", 1],
      ["2026-06-01", "small", 1],
      ["2026-06-01", "big-before", 8],
    ])
    expect(toSlope(now, before, "sum", 2).map((row) => row.label)).toEqual([
      "big-now",
      "big-before",
    ])
  })
})

describe("what is offered", () => {
  it("offers a calendar for at least fourteen ungrouped days", () => {
    expect(supportedKinds(load("events"))).toContain("calendar")
    const short: MetricResult = {
      metric: "events",
      points: Array.from({ length: 13 }, (_, index) => ({
        bucket: `2026-07-${String(index + 1).padStart(2, "0")}`,
        group: {},
        value: 1,
      })),
    }
    expect(supportedKinds(short)).not.toContain("calendar")
  })

  it("offers a punchcard for at least two days of hours", () => {
    expect(supportedKinds(load("events.hourly"))).toContain("punchcard")
    expect(supportedKinds(load("events.hourly"))).not.toContain("calendar")
    expect(supportedKinds(load("events"))).not.toContain("punchcard")
  })

  it("offers a slope only where the screen can load the previous period", () => {
    const grouped = load("events.grouped")
    expect(supportedKinds(grouped)).not.toContain("slope")
    expect(supportedKinds(grouped, undefined, { canCompare: true })).toContain("slope")
  })

  it("offers neither calendar nor punchcard for a grouped answer", () => {
    const kinds = supportedKinds(load("events.grouped"))
    expect(kinds).not.toContain("calendar")
    expect(kinds).not.toContain("punchcard")
    expect(kinds).toContain("bump")
  })
})
