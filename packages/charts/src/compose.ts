import type { MetricResult } from "@kansoku-ui/api"

import { groupKeysOf } from "./group-keys"

export { isStructuralKey, keyLabel } from "./group-keys"

/**
 * Reserved group keys start with `@`, which no kansoku group key can. A composed answer is an
 * ordinary `MetricResult`, so every kind, the table, and CSV work on it unchanged; only a kind that
 * must tell parts apart looks at the key.
 */
export const COHORT_PART_KEY = "@cohort"
export const METRIC_PART_KEY = "@metric"

export interface ResultPart {
  id: string
  label: string
  result: MetricResult
}

/** One result from several: each part's points, tagged with the part's label under `key`. */
export function composeResults(parts: readonly ResultPart[], key: string): MetricResult {
  const metrics = new Set(parts.map((part) => part.result.metric))
  const [only] = metrics
  return {
    metric: metrics.size === 1 && only !== undefined ? only : "composed",
    points: parts.flatMap(({ label, result }) =>
      result.points.map((point) => ({
        ...point,
        group: { [key]: label, ...point.group },
      })),
    ),
  }
}

/** The reserved key of a composed answer, if it is one. */
export function partKeyOf(result: MetricResult): string | undefined {
  return groupKeysOf(result).find((key) => key.startsWith("@"))
}

/** The inverse of `composeResults`, with labels in first-seen order. */
export function splitParts(
  result: MetricResult,
  key: string,
): { label: string; result: MetricResult }[] {
  const parts = new Map<string, MetricResult["points"]>()
  for (const point of result.points) {
    const { [key]: label, ...group } = point.group
    const name = label ?? ""
    const points = parts.get(name) ?? []
    points.push({ ...point, group })
    parts.set(name, points)
  }
  return [...parts].map(([label, points]) => ({
    label,
    result: { metric: result.metric, points },
  }))
}
