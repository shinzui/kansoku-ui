import type { MetricPoint, MetricResult, Reduction, TimeGrain } from "@kansoku-ui/api"

import { parseBucket } from "../format"

function collapse(points: readonly MetricPoint[], reduction: Reduction): number {
  if (reduction === "last") {
    const latest = points.reduce((best, point) =>
      bucketTime(point) >= bucketTime(best) ? point : best,
    )
    return latest.value
  }
  const sum = points.reduce((total, point) => total + point.value, 0)
  return reduction === "sum" ? sum : sum / points.length
}

const bucketTime = (point: MetricPoint) =>
  point.bucket === null ? Number.NEGATIVE_INFINITY : parseBucket(point.bucket).getTime()

const groupKey = (group: MetricPoint["group"]) =>
  JSON.stringify(Object.entries(group).toSorted(([a], [b]) => (a < b ? -1 : 1)))

/**
 * One unbucketed point per distinct group. An absent bucket is ignored, never counted as a zero, so
 * an average is over the buckets kansoku answered.
 */
export function reduceResult(result: MetricResult, reduction: Reduction): MetricResult {
  const groups = new Map<string, { group: MetricPoint["group"]; points: MetricPoint[] }>()
  for (const point of result.points) {
    const key = groupKey(point.group)
    const entry = groups.get(key) ?? { group: point.group, points: [] }
    entry.points.push(point)
    groups.set(key, entry)
  }
  return {
    metric: result.metric,
    points: [...groups.values()].map(({ group, points }) => ({
      bucket: null,
      group,
      value: collapse(points, reduction),
    })),
  }
}

interface WeightedSum {
  group: MetricPoint["group"]
  product: number
  weight: number
}

/** Σ(rate·weight) and Σweight per group, over the points both answers have. */
function weightedSums(rate: MetricResult, weight: MetricResult): Map<string, WeightedSum> {
  const weights = new Map<string, number>()
  for (const point of weight.points) {
    weights.set(`${point.bucket ?? ""}\u0000${groupKey(point.group)}`, point.value)
  }
  const sums = new Map<string, WeightedSum>()
  for (const point of rate.points) {
    const key = groupKey(point.group)
    const w = weights.get(`${point.bucket ?? ""}\u0000${key}`)
    if (w === undefined) continue
    const entry = sums.get(key) ?? { group: point.group, product: 0, weight: 0 }
    entry.product += point.value * w
    entry.weight += w
    sums.set(key, entry)
  }
  return sums
}

/**
 * The exact rate over a range from a per-bucket rate and its per-bucket denominator, joined on
 * bucket and group: Σ(rate·weight)/Σweight. A bounce rate is bounced/sessions per bucket, so
 * weighting by sessions gives bounced/sessions over the range, where a plain average would give a
 * quiet day the weight of a busy one. Null when there is no weight at all.
 */
export function weightedReduce(rate: MetricResult, weight: MetricResult): number | null {
  let product = 0
  let total = 0
  for (const sum of weightedSums(rate, weight).values()) {
    product += sum.product
    total += sum.weight
  }
  return total === 0 ? null : product / total
}

/** `weightedReduce` per group: one unbucketed point each; a group without weight stays absent. */
export function weightedReduceByGroup(rate: MetricResult, weight: MetricResult): MetricResult {
  return {
    metric: rate.metric,
    points: [...weightedSums(rate, weight).values()]
      .filter((sum) => sum.weight !== 0)
      .map((sum) => ({ bucket: null, group: sum.group, value: sum.product / sum.weight })),
  }
}

const AVERAGE_BY_GRAIN: Record<TimeGrain, string> = {
  hour: "hourly average",
  day: "daily average",
  week: "weekly average",
  month: "monthly average",
}

/** How a reduced number describes itself on an axis or a tooltip. */
export function reductionLabel(reduction: Reduction, grain: TimeGrain | undefined): string {
  if (reduction === "sum") return "total"
  if (reduction === "last") return "latest"
  return AVERAGE_BY_GRAIN[grain ?? "day"]
}
