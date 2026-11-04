import type { MetricPoint, MetricResult } from "@kansoku-ui/api"

import { groupValueLabel } from "../format"
import { dimensionsOf } from "../kinds"

export interface FunnelStep {
  index: number
  step: string
  /** Reached count; null when the answer holds timings only (`measure=time_to_convert`). */
  reached: number | null
  /** Share of the previous step; 1 for the first step. */
  fromPrevious: number | null
  fromFirst: number | null
  p50Seconds: number | null
  p90Seconds: number | null
  /** The point this step's reach came from, for inspection. */
  point: MetricPoint | null
}

export interface FunnelSeries {
  /** The grouping value, or "" when not grouped. */
  group: string
  steps: FunnelStep[]
  /** Attempts under `counting=totals`, including partial ones. */
  entries: number | null
}

/** Steps by `group.index`, per grouping value; `variant` counts as one for experiment funnels. */
export function toFunnelSteps(result: MetricResult): FunnelSeries[] {
  const dimensions = [
    ...dimensionsOf(result),
    ...(result.points.some((point) => "variant" in point.group) ? ["variant"] : []),
  ]
  const groups = new Map<string, MetricResult["points"]>()
  for (const point of result.points) {
    const label = dimensions.map((key) => groupValueLabel(point.group[key] ?? null)).join(" · ")
    groups.set(label, [...(groups.get(label) ?? []), point])
  }
  return [...groups].map(([group, points]) => {
    const steps = new Map<number, FunnelStep>()
    let entries: number | null = null
    for (const point of points) {
      const { group: keys, value } = point
      if (keys.measure === "entries") {
        entries = value
        continue
      }
      const index = Number(keys.index)
      const step = steps.get(index) ?? {
        index,
        step: keys.step ?? "",
        reached: null,
        fromPrevious: null,
        fromFirst: null,
        p50Seconds: null,
        p90Seconds: null,
        point: null,
      }
      if (keys.measure === "p50_seconds") step.p50Seconds = value
      else if (keys.measure === "p90_seconds") step.p90Seconds = value
      else {
        step.reached = value
        step.point = point
      }
      steps.set(index, step)
    }
    const ordered = [...steps.values()].toSorted((left, right) => left.index - right.index)
    const first = ordered[0]?.reached ?? null
    for (const [position, step] of ordered.entries()) {
      const previous = position === 0 ? step.reached : (ordered[position - 1]?.reached ?? null)
      if (step.reached !== null) {
        step.fromPrevious = previous ? step.reached / previous : null
        step.fromFirst = first ? step.reached / first : null
      }
    }
    return { group, steps: ordered, entries }
  })
}
