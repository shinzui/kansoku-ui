import { metricResult } from "@kansoku-ui/api"
import { fixture } from "@kansoku-ui/testing"
import { render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it } from "vitest"

import { CHART_KINDS, type ChartKind, supportedKinds } from "./kinds"
import { MetricChart } from "./metric-chart"
import {
  chartKind,
  FAMILY_ORDER,
  KIND_DEFINITIONS,
  kindFamily,
  kindLabel,
  kindRequirements,
} from "./registry"
import { type ResultShape, shapeOf } from "./shape"

const load = (name: string) => metricResult.parse(fixture(name))

const SHAPES: ResultShape[] = [
  "empty",
  "single",
  "series",
  "grouped-series",
  "values",
  "measures",
  "lifecycle",
  "funnel",
  "retention",
  "paths",
  "variants",
  "composed-metrics",
]

describe("the kind registry", () => {
  it("registers exactly the kinds CHART_KINDS lists, each once", () => {
    const ids = KIND_DEFINITIONS.map((definition) => definition.id)
    expect(ids.toSorted()).toEqual([...CHART_KINDS].toSorted())
  })

  it("gives every kind a way to draw", () => {
    for (const definition of KIND_DEFINITIONS) {
      expect(definition.draw ?? definition.component, definition.id).toBeDefined()
    }
  })

  it("offers a table for every shape, last", () => {
    for (const shape of SHAPES) {
      const offered = KIND_DEFINITIONS.flatMap((definition) => {
        const order = definition.order[shape]
        return order === undefined ? [] : [{ id: definition.id, order }]
      }).toSorted((left, right) => left.order - right.order)
      expect(offered.at(-1)?.id, shape).toBe("table")
    }
  })

  it("names a family the picker knows for every kind", () => {
    for (const id of CHART_KINDS) {
      expect(FAMILY_ORDER).toContain(kindFamily(id))
      expect(kindLabel(id).length).toBeGreaterThan(0)
    }
  })

  it("refuses a kind nobody registered", () => {
    expect(() => chartKind("nope" as ChartKind)).toThrow(/Unregistered/)
  })
})

describe("shapeOf", () => {
  it.each<[string, ResultShape]>([
    ["events", "series"],
    ["events.grouped", "grouped-series"],
    ["conversion", "single"],
    ["conversion.grouped", "values"],
    ["stickiness", "measures"],
    ["lifecycle", "lifecycle"],
    ["funnel", "funnel"],
    ["experiments-funnel", "funnel"],
    ["retention", "retention"],
    ["paths", "paths"],
    ["experiments", "variants"],
    ["experiments-conversion", "variants"],
    ["experiments.diagnostics", "variants"],
  ])("classifies %s as %s", (name, shape) => {
    expect(shapeOf(load(name))).toBe(shape)
  })

  it("answers empty for no points, unless an analysis names itself", () => {
    expect(shapeOf({ metric: "events", points: [] })).toBe("empty")
    expect(shapeOf({ metric: "funnel", points: [] })).toBe("funnel")
  })

  it("reads the route when a metric is named after itself", () => {
    const events = load("events")
    const stickiness = { route: "stickiness" } as Parameters<typeof shapeOf>[1]
    expect(shapeOf({ ...events, metric: "saved" }, stickiness)).toBe("measures")
  })
})

describe("a kind that requires the previous period", () => {
  const WAITS = "waits" as ChartKind

  afterEach(() => {
    const index = KIND_DEFINITIONS.findIndex((definition) => definition.id === WAITS)
    if (index >= 0) KIND_DEFINITIONS.splice(index, 1)
  })

  function register() {
    KIND_DEFINITIONS.push({
      id: WAITS,
      label: "Waits",
      family: "change",
      order: { series: 500 },
      requires: () => ({ comparison: true }),
      draw: (context) => chartKind("line").draw?.(context),
    })
  }

  it("is offered only where the screen can load one", () => {
    register()
    const result = load("events")
    expect(supportedKinds(result)).not.toContain(WAITS)
    expect(supportedKinds(result, undefined, { canCompare: false })).not.toContain(WAITS)
    expect(supportedKinds(result, undefined, { canCompare: true })).toContain(WAITS)
    expect(kindRequirements(WAITS, { result, canCompare: true }).comparison).toBe(true)
  })

  it("draws a placeholder until the comparison arrives", () => {
    register()
    const result = load("events")
    const { container, rerender } = render(<MetricChart result={result} kind={WAITS} />)
    expect(screen.getByTestId("chart-waiting").textContent).toBe("Loading the previous period…")
    expect(container.querySelector("svg.ts-chart")).toBeNull()
    rerender(
      <MetricChart
        result={result}
        kind={WAITS}
        options={{ comparison: { result, label: "previous period" } }}
      />,
    )
    expect(screen.queryByTestId("chart-waiting")).toBeNull()
    expect(container.querySelector("svg.ts-chart")).not.toBeNull()
  })
})
