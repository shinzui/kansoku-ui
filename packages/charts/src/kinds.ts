import type { MetricQuery, MetricResult } from "@kansoku-ui/api"

import { KIND_DEFINITIONS, type KindContext } from "./registry"
import { shapeOf } from "./shape"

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
  "retention-cohorts",
  "retention-matrix",
  "retention-curves",
  "retention-trend",
  "flow",
  "variants",
  "panels",
  "scatter",
  "treemap",
  "diverging",
  "waterfall",
  "calendar",
  "punchcard",
  "bump",
  "slope",
] as const

export type ChartKind = (typeof CHART_KINDS)[number]

export { dimensionsOf, groupKeysOf, isStructuralKey, keyLabel, structuralKeys } from "./group-keys"

/**
 * The kinds a result's shape can render, in display order; the first is the default. `query` names
 * a route when the result's metric cannot. A kind that needs the previous period is offered only
 * where the screen can load one (`canCompare`).
 */
export function supportedKinds(
  result: MetricResult,
  query?: MetricQuery,
  extra?: { canCompare?: boolean },
): readonly ChartKind[] {
  const shape = shapeOf(result, query)
  const context: KindContext = { result, query, canCompare: extra?.canCompare === true }
  return KIND_DEFINITIONS.flatMap((definition) => {
    const order = definition.order[shape]
    if (order === undefined) return []
    if (definition.when && !definition.when(context)) return []
    if (definition.requires?.(context).comparison && !context.canCompare) return []
    return [{ id: definition.id, order }]
  })
    .toSorted((left, right) => left.order - right.order)
    .map((entry) => entry.id)
}
