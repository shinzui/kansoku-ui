import { composeResults, METRIC_PART_KEY } from "@kansoku-ui/charts"

import type { FixtureOf, Scenario } from "./types"

const PART_META = {
  Sessions: { valueKind: "count", reduction: "sum", axisLabel: "Sessions (total)" },
  "Bounce rate": {
    valueKind: "ratio",
    reduction: "average",
    axisLabel: "Bounce rate (daily average)",
  },
} as const

function sessionsAndBounce(fixture: FixtureOf, sessions: string, bounce: string) {
  return composeResults(
    [
      { id: "sessions", label: "Sessions", result: fixture(sessions) },
      { id: "bounce", label: "Bounce rate", result: fixture(bounce) },
    ],
    METRIC_PART_KEY,
  )
}

export const multiMeasureScenarios: Scenario[] = [
  {
    name: "panels-stickiness",
    build: (fixture) => ({
      kind: "panels",
      grain: "day",
      result: fixture("stickiness"),
      options: { seriesKinds: { ratio: "ratio" } },
    }),
  },
  {
    name: "panels-metrics",
    build: (fixture) => ({
      kind: "panels",
      grain: "day",
      result: sessionsAndBounce(fixture, "sessions", "sessions.bounce-rate"),
      options: { partMeta: PART_META },
    }),
  },
  {
    name: "scatter-metrics",
    build: (fixture) => ({
      kind: "scatter",
      grain: "day",
      result: sessionsAndBounce(fixture, "sessions.grouped", "sessions.bounce-rate.grouped"),
      options: { partMeta: PART_META },
    }),
  },
]
