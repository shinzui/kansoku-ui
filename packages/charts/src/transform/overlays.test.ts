import { describe, expect, it } from "vitest"

import { bucketOf, cumulativeSeries, movingAverage, windowLabel } from "./overlays"
import type { Series } from "./series"

function series(values: (number | null)[]): Series {
  return {
    key: "web",
    label: "web",
    group: { source: "web" },
    total: 0,
    points: values.map((value, index) => {
      const bucket = `2026-07-${String(index + 1).padStart(2, "0")}`
      return {
        bucket,
        date: new Date(`${bucket}T00:00:00Z`),
        value,
        source: value === null ? null : { bucket, group: { source: "web" }, value },
      }
    }),
  }
}
const valuesOf = (one: Series | undefined) => one?.points.map((point) => point.value)

describe("movingAverage", () => {
  it("is absent until the window is full", () => {
    expect(valuesOf(movingAverage([series([1, 2, 3, 4])], 2)[0])).toEqual([null, 1.5, 2.5, 3.5])
  })

  it("is absent wherever the window holds a gap, not an average of what is left", () => {
    const [average] = movingAverage([series([1, 2, null, 4, 5, 6])], 2)
    expect(valuesOf(average)).toEqual([null, 1.5, null, null, 4.5, 5.5])
  })

  it("keeps a series' identity and buckets, but no source to inspect", () => {
    const [average] = movingAverage([series([1, 2, 3])], 2)
    expect(average?.key).toBe("web")
    expect(average?.points.map((point) => point.bucket)).toEqual([
      "2026-07-01",
      "2026-07-02",
      "2026-07-03",
    ])
    expect(average?.points.every((point) => point.source === null)).toBe(true)
  })
})

describe("cumulativeSeries", () => {
  it("is a running total", () => {
    expect(valuesOf(cumulativeSeries([series([1, 2, 3])])[0])).toEqual([1, 3, 6])
  })

  it("has nothing before the first value, and carries the total across later gaps", () => {
    expect(valuesOf(cumulativeSeries([series([null, 2, null, 3])])[0])).toEqual([null, 2, 2, 5])
  })

  it("has no source to inspect", () => {
    const [total] = cumulativeSeries([series([1, 2])])
    expect(total?.points.every((point) => point.source === null)).toBe(true)
  })
})

describe("bucketOf", () => {
  const days = ["2026-07-13", "2026-07-14"]
  it("finds a day's own bucket, and nothing outside the answer", () => {
    expect(bucketOf("2026-07-14", "day", days)).toBe("2026-07-14")
    expect(bucketOf("2026-09-01", "day", days)).toBeNull()
    expect(bucketOf("2026-07-14", undefined, days)).toBe("2026-07-14")
  })

  it("finds the Monday of a week, and the first of a month", () => {
    expect(bucketOf("2026-07-16", "week", ["2026-07-13"])).toBe("2026-07-13")
    expect(bucketOf("2026-07-13", "week", ["2026-07-13"])).toBe("2026-07-13")
    expect(bucketOf("2026-07-19", "week", ["2026-07-13"])).toBe("2026-07-13")
    expect(bucketOf("2026-07-16", "month", ["2026-07-01"])).toBe("2026-07-01")
  })

  it("finds midnight for an hour bucket", () => {
    expect(bucketOf("2026-07-16", "hour", ["2026-07-16 00:00:00"])).toBe("2026-07-16 00:00:00")
  })
})

describe("windowLabel", () => {
  it("says the window in the grain's own words", () => {
    expect(windowLabel(7, "day")).toBe("7-day")
    expect(windowLabel(4, "week")).toBe("4-week")
    expect(windowLabel(24, "hour")).toBe("24-hour")
    expect(windowLabel(7, undefined)).toBe("7-day")
  })
})
