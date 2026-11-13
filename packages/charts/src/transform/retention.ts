import type { MetricPoint, MetricResult } from "@kansoku-ui/api"

import { groupValueLabel, parseBucket } from "../format"
import { dimensionsOf } from "../group-keys"

/** The summary row: every cohort's retained people over their sizes, offset by offset. */
export const ALL_COHORTS_LABEL = "Average"

/** A cohort's length; kansoku's IR-20 `period`. */
export type RetentionPeriodName = "day" | "week" | "month"

const PERIOD_LETTER: Record<RetentionPeriodName, string> = { day: "D", week: "W", month: "M" }
const PERIOD_ADJECTIVE: Record<RetentionPeriodName, string> = {
  day: "daily",
  week: "weekly",
  month: "monthly",
}

/** `D0`, `W3`, `M1`: offset N in the period's units. */
export function offsetLabel(offset: number, period: RetentionPeriodName = "day"): string {
  return `${PERIOD_LETTER[period]}${offset}`
}

/** "day 1", "week 4", "month 2": an offset in words, for sentences and series names. */
export function offsetWords(offset: number, period: RetentionPeriodName = "day"): string {
  return `${period} ${offset}`
}

const MONTH = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" })

/** A cohort by its start: "7 Sep" for a day or a week, "Sep 2026" for a month. */
export function cohortLabel(cohort: string, period: RetentionPeriodName = "day"): string {
  const date = new Date(`${cohort.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return cohort
  const month = MONTH.format(date)
  return period === "month" ? `${month} ${date.getUTCFullYear()}` : `${date.getUTCDate()} ${month}`
}
const DAY_MS = 86_400_000

export interface RetentionCell {
  cohort: string
  offset: number
  /** The retained count; null when the offset has not matured (it is absent, not zero). */
  value: number | null
  /** The share of the cohort's size at offset 0. */
  ratio: number | null
  point: MetricPoint | null
}

export interface RetentionMatrix {
  /** The extra grouping value; "" when the query was not grouped. */
  group: string
  cohorts: string[]
  offsets: number[]
  sizes: Record<string, number>
  cells: RetentionCell[]
  /** The weighted row across cohorts, labelled "All cohorts"; its `point` is always null. */
  summary: (RetentionCell & { size: number })[]
}

/** One offset's retention across cohorts. */
export interface WeightedPoint {
  offset: number
  /** Retained, over the cohorts that have this offset. */
  value: number
  /** The sizes of those same cohorts. */
  size: number
  ratio: number
}

/**
 * Retained over size, summed across the cohorts that have each offset. A mean of ratios would let
 * three people count as much as three thousand. An immature cohort stays out of both sums, because
 * kansoku omits its offset rather than reporting zero, and counting it would understate retention.
 */
export function weightedCurve(matrix: Pick<RetentionMatrix, "cells" | "sizes">): WeightedPoint[] {
  const totals = new Map<number, { value: number; size: number }>()
  for (const cell of matrix.cells) {
    if (cell.value === null || cell.ratio === null) continue
    const entry = totals.get(cell.offset) ?? { value: 0, size: 0 }
    entry.value += cell.value
    entry.size += matrix.sizes[cell.cohort] ?? 0
    totals.set(cell.offset, entry)
  }
  return [...totals]
    .toSorted(([left], [right]) => left - right)
    .map(([offset, { value, size }]) => ({ offset, value, size, ratio: value / size }))
}

/** The weighted curve across several matrices: every segment's cohorts counted together. */
export function pooledCurve(matrices: readonly RetentionMatrix[]): WeightedPoint[] {
  const totals = new Map<number, { value: number; size: number }>()
  for (const point of matrices.flatMap(weightedCurve)) {
    const entry = totals.get(point.offset) ?? { value: 0, size: 0 }
    entry.value += point.value
    entry.size += point.size
    totals.set(point.offset, entry)
  }
  return [...totals]
    .toSorted(([left], [right]) => left - right)
    .map(([offset, { value, size }]) => ({ offset, value, size, ratio: value / size }))
}

/** One matrix per extra grouping value; a point kansoku omitted stays a blank cell. */
export function toRetentionMatrix(result: MetricResult): RetentionMatrix[] {
  const dimensions = dimensionsOf(result)
  const groups = new Map<string, MetricResult["points"]>()
  for (const point of result.points) {
    const label = dimensions.map((key) => groupValueLabel(point.group[key] ?? null)).join(" · ")
    groups.set(label, [...(groups.get(label) ?? []), point])
  }
  return [...groups].map(([group, points]) => {
    const present = new Map<string, MetricPoint>()
    const sizes: Record<string, number> = {}
    const cohorts = new Set<string>()
    const offsets = new Set<number>()
    for (const point of points) {
      const { group: keys, value } = point
      const cohort = keys.cohort ?? ""
      const offset = Number(keys.offset)
      cohorts.add(cohort)
      offsets.add(offset)
      present.set(`${cohort}|${offset}`, point)
      if (offset === 0) sizes[cohort] = value
    }
    const sortedCohorts = [...cohorts].toSorted()
    const sortedOffsets = [...offsets].toSorted((left, right) => left - right)
    const cells = sortedCohorts.flatMap((cohort) =>
      sortedOffsets.map((offset): RetentionCell => {
        const point = present.get(`${cohort}|${offset}`) ?? null
        const value = point?.value ?? null
        const size = sizes[cohort]
        return {
          cohort,
          offset,
          value,
          ratio: value === null || !size ? null : value / size,
          point,
        }
      }),
    )
    const summary = weightedCurve({ cells, sizes }).map(({ offset, value, size, ratio }) => ({
      cohort: ALL_COHORTS_LABEL,
      offset,
      value,
      ratio,
      size,
      point: null,
    }))
    return { group, cohorts: sortedCohorts, offsets: sortedOffsets, sizes, cells, summary }
  })
}

export interface RetentionTrendRow {
  rowKey: string
  series: string
  cohort: string
  date: Date
  offset: number
  /** Null marks a cohort day the series has no answer for, so the line breaks there. */
  ratio: number | null
  value: number | null
  size: number | null
  point: MetricPoint | null
}

/**
 * Every calendar day from the first cohort to the last. A day nobody first appeared on has no cohort
 * in the answer, and a line through only the days present would bridge it with a value nobody saw.
 */
function everyDayOf(cohorts: readonly string[]): string[] {
  const sorted = [...new Set(cohorts)].toSorted()
  const first = sorted[0]
  const last = sorted.at(-1)
  if (first === undefined || last === undefined) return []
  const days: string[] = []
  const end = parseBucket(last).getTime()
  for (let at = parseBucket(first).getTime(); at <= end; at += DAY_MS) {
    days.push(new Date(at).toISOString().slice(0, 10))
  }
  return days
}

/** The smallest offset that says something, which is not the cohort's own day. */
export function defaultTrendOffset(matrices: readonly RetentionMatrix[]): number | undefined {
  return matrices
    .flatMap((matrix) => matrix.offsets)
    .filter((offset) => offset > 0)
    .toSorted((left, right) => left - right)[0]
}

function trendSeries(
  series: string,
  matrix: RetentionMatrix,
  offset: number,
  cohortDays: readonly string[],
): RetentionTrendRow[] {
  const cells = new Map(
    matrix.cells
      .filter((cell) => cell.offset === offset && cell.ratio !== null)
      .map((cell) => [cell.cohort, cell]),
  )
  const last = cohortDays.findLastIndex((cohort) => cells.has(cohort))
  // A series stops where its offset becomes immature; a gap before that stays a gap.
  return cohortDays.slice(0, last + 1).map((cohort) => {
    const cell = cells.get(cohort)
    return {
      rowKey: `${series}|${cohort}`,
      series,
      cohort,
      date: parseBucket(cohort),
      offset,
      ratio: cell?.ratio ?? null,
      value: cell?.value ?? null,
      size: cell ? (matrix.sizes[cohort] ?? null) : null,
      point: cell?.point ?? null,
    }
  })
}

/**
 * Day-N retention across cohort days: one series per offset, or, for a grouped answer, one per
 * segment at a single offset, because segments times offsets is too many lines to read.
 */
export function toRetentionTrend(
  result: MetricResult,
  options: { offset?: number | undefined; period?: RetentionPeriodName | undefined } = {},
): RetentionTrendRow[] {
  const unit = { day: "Day", week: "Week", month: "Month" }[options.period ?? "day"]
  const matrices = toRetentionMatrix(result)
  const starts = matrices.flatMap((matrix) => matrix.cohorts)
  // Weekly and monthly cohorts are their own steps; days between them are not missing cohorts.
  const cohortDays =
    (options.period ?? "day") === "day" ? everyDayOf(starts) : [...new Set(starts)].toSorted()
  const [first] = matrices
  if (!first) return []
  if (matrices.length === 1 && first.group === "") {
    return first.offsets
      .filter((offset) => offset > 0)
      .flatMap((offset) => trendSeries(`${unit} ${offset}`, first, offset, cohortDays))
  }
  const fallback = defaultTrendOffset(matrices)
  const wanted = options.offset ?? fallback
  const offset = matrices.some((matrix) => wanted !== undefined && matrix.offsets.includes(wanted))
    ? wanted
    : fallback
  if (offset === undefined) return []
  return matrices.flatMap((matrix) => trendSeries(matrix.group, matrix, offset, cohortDays))
}

/** What a cohort analysis leads with: who is in it, and how many came back. */
export interface RetentionSummary {
  period: RetentionPeriodName
  /** Sum of every cohort's size: cohorts are disjoint, so this counts each person once. */
  people: number
  cohorts: number
  /** Weighted average at the first non-zero offset with an average; null when none is mature. */
  first: WeightedPoint | null
  /** Weighted average at the largest offset any cohort has reached. */
  latest: WeightedPoint | null
  /** The offset at the middle of the averaged offsets, for the sentence; null with fewer than 3. */
  middle: WeightedPoint | null
}

/** Pools every segment's cohorts, weighting by size (ADR-16 keeps the weighting rule). */
export function toRetentionSummary(
  result: MetricResult,
  period: RetentionPeriodName = "day",
): RetentionSummary {
  const matrices = toRetentionMatrix(result)
  const people = matrices.reduce(
    (total, matrix) => total + Object.values(matrix.sizes).reduce((sum, size) => sum + size, 0),
    0,
  )
  const cohorts = new Set(matrices.flatMap((matrix) => matrix.cohorts)).size
  const curve = pooledCurve(matrices).filter((point) => point.offset > 0 && point.size > 0)
  const first = curve[0] ?? null
  const latest = curve.at(-1) ?? null
  const middle = curve.length >= 3 ? (curve[Math.floor((curve.length - 1) / 2)] ?? null) : null
  return { period, people, cohorts, first, latest, middle }
}

const percent = (ratio: number) => `${(ratio * 100).toFixed(1)}%`

/** "620 people in 9 weekly cohorts. Average retention: week 1 21.6%, week 4 19.3%." */
export function retentionSentence(summary: RetentionSummary): string {
  const { period, people, cohorts, first, middle } = summary
  const who = `${people.toLocaleString("en")} ${people === 1 ? "person" : "people"} in ${cohorts} ${PERIOD_ADJECTIVE[period]} ${cohorts === 1 ? "cohort" : "cohorts"}.`
  if (!first) return `${who} No cohort has reached ${offsetWords(1, period)} yet.`
  const parts = [first, ...(middle ? [middle] : [])].map(
    (point) => `${offsetWords(point.offset, period)} ${percent(point.ratio)}`,
  )
  return `${who} Average retention: ${parts.join(", ")}.`
}
