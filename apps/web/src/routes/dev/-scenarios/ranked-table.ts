import {
  composeResults,
  METRIC_PART_KEY,
  reduceResult,
  weightedReduceByGroup,
} from "@kansoku-ui/charts"

import type { Scenario } from "./types"

/** The Reports page's ranked table: sessions, page views and an exactly weighted bounce rate. */
export const rankedTableScenarios: Scenario[] = [
  {
    name: "ranked-table-sources",
    build: (fixture) => ({
      kind: "table",
      result: composeResults(
        [
          {
            id: "sessions",
            label: "Sessions",
            result: reduceResult(fixture("sessions.grouped"), "sum"),
          },
          {
            id: "page-views",
            label: "Page views",
            result: reduceResult(fixture("page-views.grouped"), "sum"),
          },
          {
            id: "bounce-rate",
            label: "Bounce rate",
            result: weightedReduceByGroup(
              fixture("sessions.bounce-rate.grouped"),
              fixture("sessions.grouped"),
            ),
          },
        ],
        METRIC_PART_KEY,
      ),
      ranked: {
        dimension: "source",
        valueHeader: "Source",
        columns: [
          { label: "Sessions", valueKind: "count" },
          { label: "Page views", valueKind: "count" },
          { label: "Bounce rate", valueKind: "ratio" },
        ],
      },
    }),
  },
]
