import type { TimeGrain } from "@kansoku-ui/api"

const LOCALE = "en-US"
const compact = new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 })
const grouped = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 })
const money = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2, minimumFractionDigits: 0 })

export type ValueKind = "count" | "ratio" | "seconds" | "amount"

function formatSeconds(seconds: number): string {
  const total = Math.round(Math.abs(seconds))
  const sign = seconds < 0 ? "−" : ""
  if (total < 60) return `${sign}${total}s`
  const minutes = Math.floor(total / 60)
  if (minutes < 60) return `${sign}${minutes}m ${total % 60}s`
  const hours = Math.floor(minutes / 60)
  return `${sign}${hours}h ${String(minutes % 60).padStart(2, "0")}m`
}

/** A value by its kind: `1,234` or `12.3K`, `12.3%`, `3m 10s`, `1,234.5`. */
export function formatValue(value: number | null, kind: ValueKind = "count"): string {
  if (value === null || !Number.isFinite(value)) return "—"
  switch (kind) {
    case "ratio":
      return `${(value * 100).toFixed(1)}%`
    case "seconds":
      return formatSeconds(value)
    case "amount":
      return money.format(value)
    default:
      return Math.abs(value) >= 10_000 ? compact.format(value) : grouped.format(value)
  }
}

/**
 * A kansoku bucket as a UTC instant. Hour buckets arrive as `2026-07-01 14:00:00` (space, no zone),
 * every other grain as `YYYY-MM-DD`; a week bucket is its Monday.
 */
export function parseBucket(bucket: string): Date {
  return new Date(
    bucket.length > 10 ? `${bucket.slice(0, 10)}T${bucket.slice(11)}Z` : `${bucket}T00:00:00Z`,
  )
}

const MONTH_DAY = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})
const MONTH_YEAR = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
})

/** In UTC: hour `14:00`, day `Jul 1`, week `Wk of Jul 1`, month `Jul 2026`. */
export function formatBucket(bucket: string | null, grain: TimeGrain | undefined): string {
  if (bucket === null) return "All time"
  if (grain === "hour") return bucket.slice(11, 16)
  const date = parseBucket(bucket)
  if (Number.isNaN(date.getTime())) return bucket
  if (grain === "week") return `Wk of ${MONTH_DAY.format(date)}`
  if (grain === "month") return MONTH_YEAR.format(date)
  return MONTH_DAY.format(date)
}

/** A group value as a reader sees it: null and "" stay distinct from each other and from text. */
export function groupValueLabel(value: string | null): string {
  if (value === null) return "(missing)"
  return value === "" ? "(empty)" : value
}

const DAY_MS = 86_400_000

/** The exclusive end of a bucket: the half-open `to` a brush over it produces. */
export function bucketEnd(start: Date, grain: TimeGrain | undefined): Date {
  switch (grain) {
    case "hour":
      return new Date(start.getTime() + 3_600_000)
    case "week":
      return new Date(start.getTime() + 7 * DAY_MS)
    case "month":
      return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1))
    default:
      return new Date(start.getTime() + DAY_MS)
  }
}
