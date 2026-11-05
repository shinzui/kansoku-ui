import type { Scenario } from "./types"

export const partToWholeScenarios: Scenario[] = [
  {
    name: "treemap-two-dimensions",
    build: (fixture) => ({ kind: "treemap", grain: "day", result: fixture("events.grouped2") }),
  },
  {
    name: "diverging-lifecycle",
    build: (fixture) => ({ kind: "diverging", grain: "day", result: fixture("lifecycle") }),
  },
  {
    name: "waterfall-lifecycle",
    build: (fixture) => ({ kind: "waterfall", grain: "day", result: fixture("lifecycle") }),
  },
  {
    name: "waterfall-sources",
    build: (fixture) => ({
      kind: "waterfall",
      grain: "day",
      result: fixture("events.grouped"),
      options: {
        comparison: { result: fixture("events.grouped.previous"), label: "previous period" },
      },
    }),
  },
]
