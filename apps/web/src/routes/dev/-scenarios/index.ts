import { foundationScenarios } from "./foundation"
import { multiMeasureScenarios } from "./multi-measure"
import { partToWholeScenarios } from "./part-to-whole"
import { timePatternScenarios } from "./time-patterns"
import type { Scenario } from "./types"

export type { FixtureOf, Scenario } from "./types"

/** One array per family file, so a plan adds a file and a line and edits nobody else's. */
export const SCENARIOS: Scenario[] = [
  ...foundationScenarios,
  ...multiMeasureScenarios,
  ...partToWholeScenarios,
  ...timePatternScenarios,
]
