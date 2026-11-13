import type { CalendarDate } from "@internationalized/date"
import { formatBucket } from "@kansoku-ui/charts"

export { formatBucket }

// Every number, duration, bucket, and date on screen is formatted here. The locale is fixed: the
// page is server-rendered, and a server locale that differs from the browser's would mismatch.
const LOCALE = "en-US"

const COMPACT_ABOVE = 10_000
const compact = new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 })
const grouped = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 })

/** `1,234`, `0.35`; `12.3K` from 10,000 up unless `compact` is false. */
export function formatNumber(value: number, options: { compact?: boolean } = {}): string {
  if (!Number.isFinite(value)) return "—"
  if (options.compact !== false && Math.abs(value) >= COMPACT_ABOVE) return compact.format(value)
  return grouped.format(value)
}

/** A ratio on 0..1 as a percentage: `12.3%`. */
export function formatPercent(ratio: number, digits = 1): string {
  if (!Number.isFinite(ratio)) return "—"
  return `${(ratio * 100).toFixed(digits)}%`
}

/** `42s`, `3m 10s`, `2h 05m`. */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return "—"
  const total = Math.round(Math.abs(seconds))
  const sign = seconds < 0 ? "−" : ""
  if (total < 60) return `${sign}${total}s`
  const minutes = Math.floor(total / 60)
  if (minutes < 60) return `${sign}${minutes}m ${total % 60}s`
  const hours = Math.floor(minutes / 60)
  return `${sign}${hours}h ${String(minutes % 60).padStart(2, "0")}m`
}

const MONTH_DAY = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})
const MONTH_DAY_YEAR = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

const DAY_MS = 86_400_000
const utcDay = (text: string) => new Date(`${text.slice(0, 10)}T00:00:00Z`)

/** A half-open range as an inclusive human range: `Jul 1 – Jul 31, 2026`. */
/** One UTC day, with its year. */
export function formatDay(day: CalendarDate | string): string {
  return MONTH_DAY_YEAR.format(utcDay(day.toString()))
}

export function formatDateRange(from: CalendarDate | string, to: CalendarDate | string): string {
  const start = utcDay(from.toString())
  const end = new Date(utcDay(to.toString()).getTime() - DAY_MS)
  if (start.getTime() >= end.getTime()) return MONTH_DAY_YEAR.format(start)
  if (start.getUTCFullYear() !== end.getUTCFullYear()) {
    return `${MONTH_DAY_YEAR.format(start)} – ${MONTH_DAY_YEAR.format(end)}`
  }
  return `${MONTH_DAY.format(start)} – ${MONTH_DAY_YEAR.format(end)}`
}

/** `just now`, `3 min ago`, `2 h ago`, `3 d ago`. */
export function formatRelativeTime(date: Date | number, now: Date | number = Date.now()): string {
  const seconds = Math.round((Number(now) - Number(date)) / 1000)
  if (seconds < 10) return "just now"
  if (seconds < 60) return `${seconds} s ago`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  return `${Math.floor(hours / 24)} d ago`
}

const INSTANT = new Intl.DateTimeFormat(LOCALE, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
})

/** An ISO instant in UTC: `Oct 13, 2026, 03:16 UTC`. */
export function formatInstant(instant: string | Date): string {
  const date = typeof instant === "string" ? new Date(instant) : instant
  if (Number.isNaN(date.getTime())) return "—"
  return `${INSTANT.format(date)} UTC`
}

/** An ISO instant's UTC day, with its year: `Oct 13, 2026`. */
export function formatInstantDay(instant: string): string {
  const date = new Date(instant)
  return Number.isNaN(date.getTime()) ? "—" : MONTH_DAY_YEAR.format(date)
}
