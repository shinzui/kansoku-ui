import type { Scenario } from "./types"

export const timePatternScenarios: Scenario[] = [
  {
    name: "calendar-quarter",
    build: (fixture) => ({ kind: "calendar", grain: "day", result: fixture("events.quarter") }),
  },
  {
    name: "punchcard-hourly",
    build: (fixture) => ({ kind: "punchcard", grain: "hour", result: fixture("events.hourly") }),
  },
  {
    name: "bump-sources",
    build: (fixture) => ({ kind: "bump", grain: "day", result: fixture("events.grouped") }),
  },
  {
    name: "slope-sources",
    build: (fixture) => ({
      kind: "slope",
      grain: "day",
      result: fixture("events.grouped"),
      options: {
        comparison: { result: fixture("events.grouped.previous"), label: "previous period" },
      },
    }),
  },
]
