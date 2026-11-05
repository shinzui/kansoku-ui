import type { TimeGrain } from "@kansoku-ui/api"

import { parseBucket } from "../format"
import type { Series } from "./series"

/**
 * A trailing mean per series; null wherever the window is incomplete or holds a gap, because absent
 * data stays absent and a mean of what happens to be present changes its meaning bucket by bucket.
 */
export function movingAverage(series: readonly Series[], size: number): Series[] {
  return series.map((one) => ({
    ...one,
    points: one.points.map((point, index) => {
      const window = one.points.slice(index + 1 - size, index + 1)
      const complete = index + 1 >= size && window.every((entry) => entry.value !== null)
      const value = complete
        ? window.reduce((sum, entry) => sum + (entry.value ?? 0), 0) / size
        : null
      // A derived value has no single answer behind it to inspect.
      return { ...point, value, source: null }
    }),
  }))
}

/**
 * A running total per series: nothing before the first value, and carried across later gaps, where
 * the additive metrics this applies to had no events and the total so far is unchanged.
 */
export function cumulativeSeries(series: readonly Series[]): Series[] {
  return series.map((one) => {
    let total: number | null = null
    return {
      ...one,
      points: one.points.map((point) => {
        if (point.value !== null) total = (total ?? 0) + point.value
        return { ...point, value: total, source: null }
      }),
    }
  })
}

/** How a bucket reads in "7-day average". */
export function windowLabel(size: number, grain: TimeGrain | undefined): string {
  return `${size}-${grain ?? "day"}`
}

/** The bucket that contains a date, or null when the answer has no such bucket. */
export function bucketOf(
  date: string,
  grain: TimeGrain | undefined,
  buckets: readonly string[],
): string | null {
  const day = parseBucket(date)
  let bucket: string
  if (grain === "hour") bucket = `${date} 00:00:00`
  else if (grain === "month") bucket = `${date.slice(0, 7)}-01`
  else if (grain === "week") {
    const monday = new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 86_400_000)
    bucket = monday.toISOString().slice(0, 10)
  } else bucket = date
  return buckets.includes(bucket) ? bucket : null
}
