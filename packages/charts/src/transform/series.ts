import type { MetricPoint, MetricResult, TimeGrain } from "@kansoku-ui/api"

import { groupValueLabel, parseBucket } from "../format"
import { groupKeysOf } from "../group-keys"

export interface SeriesPoint {
  /** The bucket text as kansoku spelled it; null for an unbucketed answer. */
  bucket: string | null
  date: Date | null
  value: number | null
  /** The source point; null for a filled bucket or a folded series. */
  source: MetricPoint | null
}

export interface Series {
  /** Joined group values; stable across hiding and ordering. */
  key: string
  label: string
  group: Record<string, string | null>
  total: number
  points: SeriesPoint[]
}

export interface ToSeriesOptions {
  grain?: TimeGrain
  groupBy?: readonly string[]
  /** Default 12; null disables folding. */
  topN?: number | null
  otherLabel?: string
  fillMissing?: "gap" | "zero"
}

const SEPARATOR = " · "
export const DEFAULT_TOP_N = 12
export const DEFAULT_OTHER_LABEL = "(other)"

/** A series' key: its group values joined, with null and "" labelled so they stay distinct. */
export function seriesKeyOf(group: Record<string, string | null>, keys: readonly string[]): string {
  return keys.map((key) => groupValueLabel(group[key] ?? null)).join(SEPARATOR)
}

function bucketAfter(date: Date, grain: TimeGrain): Date {
  switch (grain) {
    case "hour":
      return new Date(date.getTime() + 3_600_000)
    case "day":
      return new Date(date.getTime() + 86_400_000)
    case "week":
      return new Date(date.getTime() + 7 * 86_400_000)
    case "month":
      return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1))
  }
}

/**
 * Every bucket from the first to the last. A real answer omits a bucket with no data, which a line
 * would bridge and a band axis would close up; with its bucket present, it reads as absent.
 */
function withAbsentBuckets(buckets: readonly string[], grain: TimeGrain): string[] {
  const [first] = buckets
  const last = buckets.at(-1)
  if (first === undefined || last === undefined) return []
  const end = parseBucket(last).getTime()
  const all = new Set(buckets)
  for (
    let date = bucketAfter(parseBucket(first), grain);
    date.getTime() < end;
    date = bucketAfter(date, grain)
  ) {
    const iso = date.toISOString()
    // In the shape the answer uses, so a present bucket is not also added as a new one.
    all.add(first.length > 10 ? `${iso.slice(0, 10)} ${iso.slice(11, 19)}` : iso.slice(0, 10))
  }
  return [...all].toSorted(
    (left, right) => parseBucket(left).getTime() - parseBucket(right).getTime(),
  )
}

function sortedBuckets(result: MetricResult, grain?: TimeGrain): (string | null)[] {
  const seen = new Set<string | null>(result.points.map((point) => point.bucket))
  const dated = [...seen]
    .filter((bucket): bucket is string => bucket !== null)
    .toSorted((left, right) => parseBucket(left).getTime() - parseBucket(right).getTime())
  return [...(seen.has(null) ? [null] : []), ...(grain ? withAbsentBuckets(dated, grain) : dated)]
}

function foldedSeries(
  folded: readonly Series[],
  label: string,
  buckets: readonly (string | null)[],
) {
  const points = buckets.map((bucket, index): SeriesPoint => {
    const values = folded.flatMap((series) => {
      const value = series.points[index]?.value
      return value === null || value === undefined ? [] : [value]
    })
    return {
      bucket,
      date: bucket === null ? null : parseBucket(bucket),
      value: values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0),
      source: null,
    }
  })
  return {
    key: label,
    label,
    group: {},
    total: folded.reduce((sum, series) => sum + series.total, 0),
    points,
  }
}

/**
 * Groups a result into series: one per distinct combination of group values, ranked by total, with
 * every absent bucket a gap or a zero (never silently the neighbouring value). Past `topN`, the
 * rest fold into one series summed per bucket. The literal group value `other` is an ordinary
 * series, distinct from the fold.
 */
export function toSeries(result: MetricResult, options: ToSeriesOptions = {}): Series[] {
  const keys = options.groupBy ?? groupKeysOf(result)
  const buckets = sortedBuckets(result, options.grain)
  const fill = options.fillMissing === "zero" ? 0 : null
  const byKey = new Map<
    string,
    { group: Record<string, string | null>; byBucket: Map<string | null, MetricPoint> }
  >()
  for (const point of result.points) {
    const key = seriesKeyOf(point.group, keys)
    const entry = byKey.get(key) ?? { group: point.group, byBucket: new Map() }
    entry.byBucket.set(point.bucket, point)
    byKey.set(key, entry)
  }
  const series = [...byKey].map(([key, { group, byBucket }]): Series => {
    const points = buckets.map((bucket): SeriesPoint => {
      const source = byBucket.get(bucket) ?? null
      return {
        bucket,
        date: bucket === null ? null : parseBucket(bucket),
        value: source ? source.value : fill,
        source,
      }
    })
    const total = points.reduce((sum, point) => sum + (point.value ?? 0), 0)
    return {
      key: key === "" ? "value" : key,
      label: key === "" ? result.metric : key,
      group,
      total,
      points,
    }
  })
  const ranked = series.toSorted(
    (left, right) => right.total - left.total || left.key.localeCompare(right.key),
  )
  const topN = options.topN === undefined ? DEFAULT_TOP_N : options.topN
  if (topN === null || ranked.length <= topN) return ranked
  const label = options.otherLabel ?? DEFAULT_OTHER_LABEL
  return [...ranked.slice(0, topN), foldedSeries(ranked.slice(topN), label, buckets)]
}

/** The series keys of a result, unfolded and ranked. */
export function seriesKeys(result: MetricResult): string[] {
  return toSeries(result, { topN: null }).map((series) => series.key)
}
