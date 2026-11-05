import { metricResult, type MetricResult } from "@kansoku-ui/api"
import { fixture } from "@kansoku-ui/testing"
import { describe, expect, it } from "vitest"

import {
  COHORT_PART_KEY,
  composeResults,
  isStructuralKey,
  keyLabel,
  METRIC_PART_KEY,
  partKeyOf,
  splitParts,
} from "./compose"
import { toCsv } from "./export/csv"
import { dimensionsOf, groupKeysOf } from "./group-keys"
import { supportedKinds } from "./kinds"
import { shapeOf } from "./shape"
import { reduceResult, reductionLabel } from "./transform/reduce"
import { toSeries } from "./transform/series"

const load = (name: string) => metricResult.parse(fixture(name))
const part = (label: string, result: MetricResult) => ({ id: label, label, result })

describe("composeResults", () => {
  const users = load("users")
  const rolling = load("users.rolling7")
  const composed = composeResults(
    [part("Power users", users), part("Everyone", rolling)],
    COHORT_PART_KEY,
  )

  it("tags every point with its part's label, first in the group", () => {
    expect(composed.points).toHaveLength(users.points.length + rolling.points.length)
    expect(Object.keys(composed.points[0]?.group ?? {})[0]).toBe(COHORT_PART_KEY)
    expect(composed.points[0]?.group[COHORT_PART_KEY]).toBe("Power users")
    expect(composed.points.at(-1)?.group[COHORT_PART_KEY]).toBe("Everyone")
  })

  it("keeps a common metric and names a mixed one composed", () => {
    expect(composed.metric).toBe(users.metric)
    const mixed = composeResults(
      [part("Users", users), part("Events", load("events"))],
      METRIC_PART_KEY,
    )
    expect(mixed.metric).toBe("composed")
  })

  it("draws cohorts as series, and keeps the key out of the dimensions", () => {
    expect(shapeOf(composed)).toBe("grouped-series")
    expect(supportedKinds(composed)).toContain("line")
    expect(
      toSeries(composed)
        .map((series) => series.label)
        .toSorted(),
    ).toEqual(["Everyone", "Power users"])
    expect(dimensionsOf(composed)).toEqual([])
    expect(groupKeysOf(composed)).toEqual([COHORT_PART_KEY])
    const grouped = composeResults([part("A", load("events.grouped"))], COHORT_PART_KEY)
    expect(dimensionsOf(grouped)).toEqual(["source"])
    expect(toSeries(grouped)[0]?.label).toMatch(/^A · /)
  })

  it("classifies composed metrics apart, because their values are not comparable", () => {
    const mixed = composeResults(
      [part("Users", users), part("Events", load("events"))],
      METRIC_PART_KEY,
    )
    expect(shapeOf(mixed)).toBe("composed-metrics")
    expect(supportedKinds(mixed)).toEqual(["panels", "table"])
  })

  it("prints the key without its marker in a CSV", () => {
    const [header, first] = toCsv(composed).split("\r\n")
    expect(header).toBe("bucket,cohort,value")
    expect(first).toContain(",Power users,")
  })

  it("is undone by splitParts, in first-seen order", () => {
    const parts = splitParts(composed, COHORT_PART_KEY)
    expect(parts.map((one) => one.label)).toEqual(["Power users", "Everyone"])
    expect(parts[0]?.result.points).toEqual(users.points)
    expect(parts[1]?.result.points).toEqual(rolling.points)
  })

  it("finds the reserved key, if there is one", () => {
    expect(partKeyOf(composed)).toBe(COHORT_PART_KEY)
    expect(partKeyOf(users)).toBeUndefined()
  })

  it("treats reserved keys as structural, and prints them plainly", () => {
    expect(isStructuralKey("@cohort")).toBe(true)
    expect(isStructuralKey("measure")).toBe(true)
    expect(isStructuralKey("source")).toBe(false)
    expect(keyLabel("@cohort")).toBe("cohort")
    expect(keyLabel("source")).toBe("source")
  })
})

const valueOf = (reduced: MetricResult, source: string) =>
  reduced.points.find((point) => point.group.source === source)?.value

describe("reduceResult", () => {
  const result: MetricResult = {
    metric: "x",
    points: [
      { bucket: "2026-07-02", group: { source: "web" }, value: 4 },
      { bucket: "2026-07-01", group: { source: "web" }, value: 2 },
      { bucket: "2026-07-01", group: { source: "app" }, value: 7 },
    ],
  }
  it("makes one unbucketed point per group", () => {
    const reduced = reduceResult(result, "sum")
    expect(reduced.points).toHaveLength(2)
    expect(reduced.points.every((point) => point.bucket === null)).toBe(true)
    expect(valueOf(reduced, "web")).toBe(6)
  })

  it("averages over the buckets kansoku answered, not over the range", () => {
    const reduced = reduceResult(result, "average")
    expect(valueOf(reduced, "web")).toBe(3)
    // `app` has no second bucket: an absent bucket is not a zero.
    expect(valueOf(reduced, "app")).toBe(7)
  })

  it("takes the latest bucket whatever order the points arrive in", () => {
    expect(valueOf(reduceResult(result, "last"), "web")).toBe(4)
  })

  it("does not care how a group's keys are ordered", () => {
    const shuffled: MetricResult = {
      metric: "x",
      points: [
        { bucket: "2026-07-01", group: { a: "1", b: "2" }, value: 1 },
        { bucket: "2026-07-02", group: { b: "2", a: "1" }, value: 2 },
      ],
    }
    expect(reduceResult(shuffled, "sum").points).toHaveLength(1)
  })

  it("answers nothing for nothing", () => {
    expect(reduceResult({ metric: "x", points: [] }, "average").points).toEqual([])
  })

  it("describes itself", () => {
    expect(reductionLabel("sum", "day")).toBe("total")
    expect(reductionLabel("average", "day")).toBe("daily average")
    expect(reductionLabel("average", "month")).toBe("monthly average")
    expect(reductionLabel("average", undefined)).toBe("daily average")
    expect(reductionLabel("last", "day")).toBe("latest")
  })
})
