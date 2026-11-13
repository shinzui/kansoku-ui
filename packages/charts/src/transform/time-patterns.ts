import {
  isWholeRange,
  type MetricPoint,
  type MetricQuery,
  type MetricResult,
  type Reduction,
  type TimeGrain,
} from "@kansoku-ui/api"

import { parseBucket } from "../format"
import { groupKeysOf } from "../group-keys"
import { reduceResult } from "./reduce"
import { type Series, seriesKeyOf } from "./series"

const DAY_MS = 86_400_000

/** Monday first: kansoku's week buckets are Mondays, so a column matches a weekly query. */
export const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

const weekdayOf = (date: Date) => (date.getUTCDay() + 6) % 7
const dayText = (date: Date) => date.toISOString().slice(0, 10)
const mondayOf = (date: Date) => new Date(date.getTime() - weekdayOf(date) * DAY_MS)

/** The share of the maximum a value is, in ten levels of the theme's intensity. */
function levelOf(value: number, maximum: number): string {
  const share = maximum > 0 ? Math.max(0, Math.min(1, value / maximum)) : 0
  return String(Math.min(9, Math.floor(share * 10)))
}

function distinctBuckets(result: MetricResult): string[] {
  const buckets = new Set<string>()
  for (const { bucket } of result.points) {
    if (bucket !== null) buckets.add(bucket)
  }
  return [...buckets]
}

/** The query's grain, or, in the gallery, what the buckets' text and spacing say. */
export function grainOf(result: MetricResult, query?: MetricQuery): TimeGrain | undefined {
  if (isWholeRange(query?.timeGrain)) return undefined
  if (query?.timeGrain) return query.timeGrain
  const buckets = distinctBuckets(result).toSorted(
    (left, right) => parseBucket(left).getTime() - parseBucket(right).getTime(),
  )
  const [first, second] = buckets
  if (first === undefined) return undefined
  if (first.length > 10) return "hour"
  if (second === undefined) return undefined
  const days = (parseBucket(second).getTime() - parseBucket(first).getTime()) / DAY_MS
  if (days === 1) return "day"
  return days === 7 ? "week" : "month"
}

export const bucketCount = (result: MetricResult) => distinctBuckets(result).length

export interface CalendarRow {
  rowKey: string
  bucket: string
  date: Date
  /** The Monday on or before the day. */
  week: string
  weekday: number
  weekdayLabel: string
  value: number
  level: string
  point: MetricPoint
}

/**
 * Weeks across and weekdays down. A day kansoku did not return has no row, and so no cell. With
 * `range` (the query's half-open dates), the columns span the whole range, not only weeks with data.
 */
export function toCalendar(
  result: MetricResult,
  range?: { from: string; to: string },
): {
  rows: CalendarRow[]
  weeks: string[]
  maximum: number
} {
  const present = result.points.filter(
    (point): point is MetricPoint & { bucket: string } => point.bucket !== null,
  )
  const maximum = Math.max(0, ...present.map((point) => point.value))
  const rows = present.map((point): CalendarRow => {
    const date = parseBucket(point.bucket)
    const weekday = weekdayOf(date)
    return {
      rowKey: point.bucket,
      bucket: point.bucket,
      date,
      week: dayText(mondayOf(date)),
      weekday,
      weekdayLabel: WEEKDAY_LABELS[weekday] ?? "",
      value: point.value,
      level: levelOf(point.value, maximum),
      point,
    }
  })
  const times = rows.map((row) => parseBucket(row.week).getTime())
  if (range && range.from < range.to) {
    times.push(mondayOf(parseBucket(range.from)).getTime())
    times.push(mondayOf(new Date(parseBucket(range.to).getTime() - DAY_MS)).getTime())
  }
  const weeks: string[] = []
  if (times.length > 0) {
    // Every week in the span, with data or without, so the columns stay in time order.
    for (let at = Math.min(...times); at <= Math.max(...times); at += 7 * DAY_MS) {
      weeks.push(dayText(new Date(at)))
    }
  }
  return { rows, weeks, maximum }
}

export const HOUR_LABELS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"))

export interface PunchcardRow {
  rowKey: string
  weekday: number
  weekdayLabel: string
  hour: number
  hourLabel: string
  value: number
  /** How many buckets this slot combines. */
  count: number
  level: string
}

/** An hourly series folded by weekday and hour, each slot combined by the metric's own rule. */
export function toPunchcard(
  result: MetricResult,
  reduction: Reduction,
): { rows: PunchcardRow[]; weeks: number } {
  const slots = new Map<string, { weekday: number; hour: number; sum: number; count: number }>()
  for (const { bucket, value } of result.points) {
    if (bucket === null) continue
    const date = parseBucket(bucket)
    const weekday = weekdayOf(date)
    const hour = date.getUTCHours()
    const key = `${weekday}|${hour}`
    const slot = slots.get(key) ?? { weekday, hour, sum: 0, count: 0 }
    slot.sum += value
    slot.count += 1
    slots.set(key, slot)
  }
  const valueOf = ({ sum, count }: { sum: number; count: number }) =>
    reduction === "sum" ? sum : sum / count
  const maximum = Math.max(0, ...[...slots.values()].map(valueOf))
  const rows = [...slots].map(([key, slot]): PunchcardRow => ({
    rowKey: key,
    weekday: slot.weekday,
    weekdayLabel: WEEKDAY_LABELS[slot.weekday] ?? "",
    hour: slot.hour,
    hourLabel: HOUR_LABELS[slot.hour] ?? "",
    value: valueOf(slot),
    count: slot.count,
    level: levelOf(valueOf(slot), maximum),
  }))
  return { rows, weeks: Math.max(0, ...rows.map((row) => row.count)) }
}

export interface BumpRow {
  rowKey: string
  label: string
  bucket: string
  date: Date
  rank: number
  value: number
  series: Series
  pointIndex: number
}

/**
 * Each bucket's series ranked from 1 by value. A series with no value there has no row, and the
 * fold is left out: `(other)` is not a group, so it has no rank to lose.
 */
export function toBump(series: readonly Series[]): BumpRow[] {
  const groups = series.filter((one) => Object.keys(one.group).length > 0)
  const buckets = new Map<string, { date: Date; entries: Omit<BumpRow, "rank">[] }>()
  for (const one of groups) {
    for (const [pointIndex, point] of one.points.entries()) {
      if (point.bucket === null || point.date === null || point.value === null) continue
      const entry = buckets.get(point.bucket) ?? { date: point.date, entries: [] }
      entry.entries.push({
        rowKey: `${one.key}|${point.bucket}`,
        label: one.label,
        bucket: point.bucket,
        date: point.date,
        value: point.value,
        series: one,
        pointIndex,
      })
      buckets.set(point.bucket, entry)
    }
  }
  return [...buckets.values()]
    .toSorted((left, right) => left.date.getTime() - right.date.getTime())
    .flatMap(({ entries }) =>
      entries
        .toSorted(
          (left, right) =>
            right.value - left.value || left.series.key.localeCompare(right.series.key),
        )
        .map((entry, index) => ({ ...entry, rank: index + 1 })),
    )
}

export interface SlopeRow {
  key: string
  label: string
  /** Null when the group exists only in the other period. */
  previous: number | null
  current: number | null
  delta: number | null
  /** The change as a share of the previous value; null when there is nothing to divide by. */
  change: number | null
}

function reducedByGroup(result: MetricResult, reduction: Reduction): Map<string, number> {
  const keys = groupKeysOf(result)
  const reduced = result.points.some((point) => point.bucket !== null)
    ? reduceResult(result, reduction).points
    : result.points
  return new Map(reduced.map((point) => [seriesKeyOf(point.group, keys), point.value]))
}

/** Each group's value in the previous period and this one, largest first. */
export function toSlope(
  result: MetricResult,
  comparison: MetricResult,
  reduction: Reduction,
  topN: number | null = null,
): SlopeRow[] {
  const now = reducedByGroup(result, reduction)
  const before = reducedByGroup(comparison, reduction)
  const rows = [...new Set([...now.keys(), ...before.keys()])].map((key): SlopeRow => {
    const current = now.get(key) ?? null
    const previous = before.get(key) ?? null
    const delta = current === null || previous === null ? null : current - previous
    return {
      key,
      label: key,
      previous,
      current,
      delta,
      change: delta === null || !previous ? null : delta / previous,
    }
  })
  const ranked = rows.toSorted(
    (left, right) =>
      Math.max(right.previous ?? 0, right.current ?? 0) -
        Math.max(left.previous ?? 0, left.current ?? 0) || left.key.localeCompare(right.key),
  )
  return topN === null ? ranked : ranked.slice(0, topN)
}
