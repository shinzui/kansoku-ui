import { metricResult } from "@kansoku-ui/api"
import { fixture } from "@kansoku-ui/testing"
import { describe, expect, it } from "vitest"

import { supportedKinds } from "./kinds"

const UNGROUPED = ["line", "area", "column", "calendar", "stat", "table"]
const SERIES_KINDS = [
  "line",
  "area",
  "area-stacked",
  "area-normalized",
  "column",
  "column-stacked",
  "column-normalized",
  "heatmap",
]
const GROUPED = [...SERIES_KINDS, "bump", "treemap", "table"]

const MATRIX: [fixtureName: string, kinds: string[]][] = [
  ["events", UNGROUPED],
  ["events.grouped", GROUPED],
  ["events.grouped2", GROUPED],
  ["events.hourly", ["line", "area", "column", "punchcard", "stat", "table"]],
  ["events.quarter", UNGROUPED],
  ["page-views", UNGROUPED],
  ["acquisition", GROUPED],
  ["sessions", UNGROUPED],
  ["sessions.bounce-rate.grouped", GROUPED],
  ["users", UNGROUPED],
  ["stickiness", ["panels", ...SERIES_KINDS, "table"]],
  ["lifecycle", ["diverging", ...SERIES_KINDS, "waterfall", "table"]],
  ["feature-adoption", GROUPED],
  ["revenue", UNGROUPED],
  ["organizations", UNGROUPED],
  ["custom", UNGROUPED],
  ["conversion", ["stat", "table"]],
  ["conversion.grouped", ["bar", "donut", "treemap", "table"]],
  ["funnel", ["funnel", "table"]],
  ["experiments-funnel", ["funnel", "table"]],
  [
    "retention",
    ["retention-cohorts", "retention-matrix", "retention-curves", "retention-trend", "table"],
  ],
  [
    "retention.grouped",
    ["retention-cohorts", "retention-matrix", "retention-curves", "retention-trend", "table"],
  ],
  ["paths", ["flow", "table"]],
  ["experiments", ["variants", "table"]],
  ["experiments-conversion", ["variants", "table"]],
  ["experiments.diagnostics", ["variants", "table"]],
]

describe("supportedKinds", () => {
  it.each(MATRIX)("%s renders as %j", (name, kinds) => {
    expect(supportedKinds(metricResult.parse(fixture(name)))).toEqual(kinds)
  })

  it("offers only a table for an empty result", () => {
    expect(supportedKinds({ metric: "events", points: [] })).toEqual(["table"])
  })

  it("uses the query's route when a result's metric cannot name it", () => {
    const result = metricResult.parse(fixture("funnel"))
    const renamed = { ...result, metric: "saved" }
    const query = { route: "funnel" } as Parameters<typeof supportedKinds>[1]
    expect(supportedKinds(renamed, query)).toEqual(["funnel", "table"])
  })
})
