import { COHORT_PART_KEY, composeResults } from "@kansoku-ui/charts"

import type { Scenario } from "./types"

export const foundationScenarios: Scenario[] = [
  {
    name: "composed-cohorts",
    build: (fixture) => ({
      kind: "line",
      grain: "day",
      result: composeResults(
        [
          { id: "power", label: "Power users", result: fixture("users") },
          { id: "everyone", label: "Everyone", result: fixture("users.rolling7") },
        ],
        COHORT_PART_KEY,
      ),
    }),
  },
]
