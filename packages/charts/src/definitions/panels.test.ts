import { metricResult, type MetricResult } from "@kansoku-ui/api"
import { fixture } from "@kansoku-ui/testing"
import { describe, expect, it } from "vitest"

import { composeResults, METRIC_PART_KEY } from "../compose"
import { supportedKinds } from "../kinds"
import { toPanels } from "../transform/panels"
import { isScatterable, toScatter } from "../transform/scatter"

const load = (name: string) => metricResult.parse(fixture(name))
const part = (label: string, result: MetricResult) => ({ id: label, label, result })
const metrics = (...parts: ReturnType<typeof part>[]) => composeResults(parts, METRIC_PART_KEY)
const META = {
  Sessions: {
    valueKind: "count" as const,
    reduction: "sum" as const,
    axisLabel: "Sessions (total)",
  },
  "Bounce rate": {
    valueKind: "ratio" as const,
    reduction: "average" as const,
    axisLabel: "Bounce rate (daily average)",
  },
}

describe("toPanels", () => {
  it("divides stickiness by value kind: the counts above, the ratio below", () => {
    const panels = toPanels(load("stickiness"), { seriesKinds: { ratio: "ratio" } })
    expect(panels.map((panel) => panel.valueKind)).toEqual(["count", "ratio"])
    expect(panels[0]?.series.map((series) => series.group.measure).toSorted()).toEqual([
      "daily_active",
      "rolling30_active",
    ])
    expect(panels[1]?.title).toBe("ratio")
  })

  it("keeps every measure in one panel when nothing says they differ", () => {
    expect(toPanels(load("stickiness"))).toHaveLength(1)
  })

  it("gives each composed metric a panel in its own units, named for the part", () => {
    const panels = toPanels(
      metrics(
        part("Sessions", load("sessions")),
        part("Bounce rate", load("sessions.bounce-rate")),
      ),
      { partMeta: META },
    )
    expect(panels.map((panel) => [panel.title, panel.valueKind])).toEqual([
      ["Sessions", "count"],
      ["Bounce rate", "ratio"],
    ])
    expect(panels[0]?.series[0]?.label).toBe("Sessions")
    expect(panels[0]?.series[0]?.group[METRIC_PART_KEY]).toBe("Sessions")
  })

  it("keeps a group's name across panels, so its colour is the same in each", () => {
    const panels = toPanels(
      metrics(
        part("Sessions", load("sessions.grouped")),
        part("Bounce rate", load("sessions.bounce-rate.grouped")),
      ),
      { partMeta: META },
    )
    const labelsOf = (index: number) =>
      panels[index]?.series.map((series) => series.label).toSorted()
    expect(labelsOf(0)).toEqual(labelsOf(1))
    expect(panels[0]?.series[0]?.key).toMatch(/^Sessions · /)
  })
})

describe("toScatter", () => {
  const composed = metrics(
    part("Sessions", load("sessions.grouped")),
    part("Bounce rate", load("sessions.bounce-rate.grouped")),
  )

  it("reduces each metric by its own rule, and joins them on the dimension", () => {
    const { rows, x, y, dropped } = toScatter(composed, META)
    expect(rows.map((row) => row.label).toSorted()).toEqual(["app", "service", "web", "worker"])
    expect(dropped).toBe(0)
    expect(x).toEqual({ axisLabel: "Sessions (total)", valueKind: "count" })
    expect(y).toEqual({ axisLabel: "Bounce rate (daily average)", valueKind: "ratio" })
    const web = rows.find((row) => row.label === "web")
    const total = load("sessions.grouped")
      .points.filter((point) => point.group.source === "web")
      .reduce((sum, point) => sum + point.value, 0)
    expect(web?.x).toBe(total)
    expect(web?.y).toBeGreaterThan(0)
    expect(web?.y).toBeLessThanOrEqual(0.6)
  })

  it("counts a group only one metric has, without placing it", () => {
    const sessions = load("sessions.grouped")
    const bounce = load("sessions.bounce-rate.grouped")
    const partial = metrics(
      part("Sessions", sessions),
      part("Bounce rate", {
        ...bounce,
        points: bounce.points.filter((point) => point.group.source !== "web"),
      }),
    )
    const { rows, dropped } = toScatter(partial, META)
    expect(rows.map((row) => row.label)).not.toContain("web")
    expect(dropped).toBe(1)
  })

  it("draws for two metrics and one dimension, and otherwise is not offered", () => {
    expect(isScatterable(composed)).toBe(true)
    expect(supportedKinds(composed)).toEqual(["panels", "scatter", "table"])

    const ungrouped = metrics(
      part("Sessions", load("sessions")),
      part("Bounce rate", load("sessions.bounce-rate")),
    )
    expect(isScatterable(ungrouped)).toBe(false)
    expect(supportedKinds(ungrouped)).toEqual(["panels", "table"])

    const three = metrics(
      part("Sessions", load("sessions.grouped")),
      part("Bounce rate", load("sessions.bounce-rate.grouped")),
      part("Again", load("sessions.grouped")),
    )
    expect(isScatterable(three)).toBe(false)
  })

  it("needs at least three joined points to show a relationship", () => {
    const keep = (result: MetricResult) => ({
      ...result,
      points: result.points.filter((point) => ["web", "app"].includes(point.group.source ?? "")),
    })
    const few = metrics(
      part("Sessions", keep(load("sessions.grouped"))),
      part("Bounce rate", keep(load("sessions.bounce-rate.grouped"))),
    )
    expect(isScatterable(few)).toBe(false)
  })
})
