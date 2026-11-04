import type { MetricQuery, MetricResult } from "@kansoku-ui/api"

export const CHART_KINDS = [
  "line",
  "area",
  "area-stacked",
  "area-normalized",
  "column",
  "column-stacked",
  "column-normalized",
  "bar",
  "donut",
  "heatmap",
  "stat",
  "table",
  "funnel",
  "retention-matrix",
  "retention-curves",
  "flow",
  "variants",
] as const

export type ChartKind = (typeof CHART_KINDS)[number]

/** Group keys routes add themselves, as opposed to dimensions a query grouped by. */
export const structuralKeys: ReadonlySet<string> = new Set([
  "step",
  "index",
  "measure",
  "status",
  "cohort",
  "offset",
  "from",
  "to",
  "variant",
  "experiment",
])

/** Every group key of a result, in first-seen order. */
export function groupKeysOf(result: MetricResult): string[] {
  const keys = new Set<string>()
  for (const { group } of result.points) {
    for (const key of Object.keys(group)) keys.add(key)
  }
  return [...keys]
}

/** The dimensions a query grouped by: the group keys minus the structural ones. */
export function dimensionsOf(result: MetricResult): string[] {
  return groupKeysOf(result).filter((key) => !structuralKeys.has(key))
}

const UNGROUPED_SERIES: readonly ChartKind[] = ["line", "area", "column", "stat", "table"]
const GROUPED_SERIES: readonly ChartKind[] = [
  "line",
  "area",
  "area-stacked",
  "area-normalized",
  "column",
  "column-stacked",
  "column-normalized",
  "heatmap",
  "table",
]
const GROUPED_VALUES: readonly ChartKind[] = ["bar", "donut", "table"]

const BY_ANALYSIS: Readonly<Record<string, readonly ChartKind[]>> = {
  funnel: ["funnel", "table"],
  experiment_funnel: ["funnel", "table"],
  retention: ["retention-matrix", "retention-curves", "table"],
  paths: ["flow", "table"],
  experiment_exposures: ["variants", "table"],
  experiment_conversion: ["variants", "table"],
  experiment_diagnostics: ["variants", "table"],
}

/**
 * The kinds a result's shape can render, in display order; the first is the default. `query` names
 * a route when the result's metric cannot (a saved custom metric is named after itself).
 */
export function supportedKinds(result: MetricResult, query?: MetricQuery): readonly ChartKind[] {
  const byMetric = BY_ANALYSIS[result.metric]
  if (byMetric) return byMetric
  const byRoute = query ? BY_ANALYSIS[query.route.replace("/", "_")] : undefined
  if (byRoute) return byRoute
  if (result.points.length === 0) return ["table"]
  const bucketed = result.points.some((point) => point.bucket !== null)
  const grouped = groupKeysOf(result).length > 0
  if (bucketed) return grouped ? GROUPED_SERIES : UNGROUPED_SERIES
  return grouped ? GROUPED_VALUES : ["stat", "table"]
}
