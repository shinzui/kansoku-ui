import type { Scenario } from "./types"

export const overlayScenarios: Scenario[] = [
  {
    name: "overlay-moving-average",
    build: (fixture) => ({
      kind: "line",
      grain: "day",
      result: fixture("events"),
      options: { movingAverage: 7 },
    }),
  },
  {
    name: "overlay-grouped-average",
    build: (fixture) => ({
      kind: "line",
      grain: "day",
      result: fixture("events.grouped"),
      options: { movingAverage: 7 },
    }),
  },
  {
    name: "overlay-cumulative",
    build: (fixture) => ({
      kind: "area",
      grain: "day",
      result: fixture("events"),
      options: { cumulative: true },
    }),
  },
  {
    name: "overlay-bands",
    build: (fixture) => ({
      kind: "line",
      grain: "day",
      result: fixture("events"),
      options: {
        referenceLines: [{ value: 400, label: "target" }],
        bands: [
          { axis: "y", from: 200, to: 300, label: "healthy" },
          { axis: "x", from: "2026-07-13", to: "2026-07-20", label: "campaign" },
        ],
      },
    }),
  },
  {
    name: "overlay-bands-column",
    build: (fixture) => ({
      kind: "column",
      grain: "day",
      result: fixture("events"),
      options: {
        bands: [{ axis: "x", from: "2026-07-13", to: "2026-07-20", label: "campaign" }],
      },
    }),
  },
  {
    name: "overlay-notes",
    build: (fixture) => ({
      kind: "line",
      grain: "day",
      result: fixture("events"),
      options: {
        annotations: [
          { at: "2026-07-10", text: "Pricing page launched" },
          {
            at: "2026-07-21",
            text: "A note long enough that it must be cut before the chart's top",
          },
          { at: "2026-09-01", text: "Outside the range, and so not drawn" },
        ],
      },
    }),
  },
]
