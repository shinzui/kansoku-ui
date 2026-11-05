import type { MetricQuery, MetricResult } from "@kansoku-ui/api"

import { groupKeysOf } from "./group-keys"

/** What an answer is, which decides the kinds that can draw it. */
export type ResultShape =
  | "empty"
  /** One unbucketed value. */
  | "single"
  /** Bucketed, ungrouped. */
  | "series"
  /** Bucketed, with group keys. */
  | "grouped-series"
  /** Unbucketed, with group keys. */
  | "values"
  /** Stickiness: bucketed, with a `measure` key whose values have different units. */
  | "measures"
  | "lifecycle"
  | "funnel"
  | "retention"
  | "paths"
  | "variants"
  /** Several metrics composed under `@metric`: their values are not comparable. */
  | "composed-metrics"

const ANALYSIS_BY_METRIC: Readonly<Record<string, ResultShape>> = {
  funnel: "funnel",
  experiment_funnel: "funnel",
  retention: "retention",
  paths: "paths",
  experiment_exposures: "variants",
  experiment_conversion: "variants",
  experiment_diagnostics: "variants",
}

const ANALYSIS_BY_ROUTE: Readonly<Record<string, ResultShape>> = {
  funnel: "funnel",
  "experiments/funnel": "funnel",
  retention: "retention",
  paths: "paths",
  experiments: "variants",
  "experiments/conversion": "variants",
}

/**
 * Classifies an answer once, so kinds can declare themselves against shapes. `query` names a route
 * when the result's metric cannot (a saved custom metric is named after itself).
 */
export function shapeOf(result: MetricResult, query?: MetricQuery): ResultShape {
  const analysis =
    ANALYSIS_BY_METRIC[result.metric] ?? (query ? ANALYSIS_BY_ROUTE[query.route] : undefined)
  if (analysis) return analysis
  if (result.points.length === 0) return "empty"
  const keys = groupKeysOf(result)
  if (keys.includes("@metric")) return "composed-metrics"
  const bucketed = result.points.some((point) => point.bucket !== null)
  const grouped = keys.length > 0
  if (bucketed) {
    if (result.metric === "lifecycle" || query?.route === "lifecycle") return "lifecycle"
    if (result.metric === "stickiness" || query?.route === "stickiness") return "measures"
    return grouped ? "grouped-series" : "series"
  }
  return grouped ? "values" : "single"
}
