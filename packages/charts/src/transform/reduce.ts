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

/**
 * One unbucketed point per distinct group. An absent bucket is ignored, never counted as a zero, so
 * an average is over the buckets kansoku answered.
 */
export function reduceResult(result: MetricResult, reduction: Reduction): MetricResult {
  const groups = new Map<string, { group: MetricPoint["group"]; points: MetricPoint[] }>()
  for (const point of result.points) {
    const key = JSON.stringify(Object.entries(point.group).toSorted(([a], [b]) => (a < b ? -1 : 1)))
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
