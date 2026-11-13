import type { MetricResult } from "@kansoku-ui/api"
import { cell, defineChart, dot, lineY, link, text } from "@tanstack/charts"
import { scaleBand } from "@tanstack/charts/scales/band"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { scalePoint } from "@tanstack/charts/scales/point"
import { scaleUtc } from "d3-scale"

import { formatBucket, formatValue, parseBucket } from "../format"
import { groupKeysOf } from "../group-keys"
import { seriesColorScale } from "../interactions"
import type { ChartKindDefinition, KindContext } from "../registry"
import { reductionLabel } from "../transform/reduce"
import {
  type BumpRow,
  bucketCount,
  type CalendarRow,
  grainOf,
  HOUR_LABELS,
  type PunchcardRow,
  type SlopeRow,
  toBump,
  toCalendar,
  toPunchcard,
  toSlope,
  WEEKDAY_LABELS,
} from "../transform/time-patterns"
import { intensityColor } from "./categorical"
import { chartTooltip, type DrawContext, valueTicks } from "./shared"

const MINIMUM_CALENDAR_DAYS = 14
/** A calendar lays out at least a quarter's columns, so a short range keeps small square cells. */
const MINIMUM_CALENDAR_WEEKS = 13
const MINIMUM_PUNCHCARD_HOURS = 48
const CALENDAR_HEIGHT = 200
const PUNCHCARD_HEIGHT = 240
const BUMP_DEFAULT_SERIES = 8

const MONTH = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" })
const LONG_DAY = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
})

const isUngrouped = ({ result }: KindContext) => groupKeysOf(result).length === 0

/** Weekdays down, Monday on top, in an instance so that absent days cannot reorder them. */
const WEEKDAY_SCALE = {
  scale: scaleBand<string>().domain(WEEKDAY_LABELS).padding(0.08),
}

/** The first week that starts in each month, which is where a month's label belongs. */
function firstWeeksOfMonths(weeks: readonly string[]): string[] {
  const seen = new Set<string>()
  return weeks.filter((week) => {
    const month = week.slice(0, 7)
    if (seen.has(month)) return false
    seen.add(month)
    return true
  })
}

export function calendarDefinition(context: DrawContext) {
  const { valueKind } = context
  const range = context.query
    ? { from: context.query.from.toString(), to: context.query.to.toString() }
    : undefined
  const { rows, weeks } = toCalendar(context.result, range)
  // The unused columns go to the right, so the weeks start at the axis.
  const spare = Math.max(0, MINIMUM_CALENDAR_WEEKS - weeks.length)
  return defineChart({
    marks: [cell(rows, { x: "week", y: "weekdayLabel", key: "rowKey", color: "level" })],
    scales: {
      x: {
        // An instance: a week with no data still has its column, and they stay in time order.
        scale: scaleBand<string>()
          .domain(weeks)
          .paddingInner(0.08)
          .paddingOuter(0.08 + spare / 2)
          .align(spare > 0 ? 0 : 0.5),
        axis: {
          ticks: {
            values: firstWeeksOfMonths(weeks),
            format: (value: unknown) => MONTH.format(parseBucket(String(value))),
          },
        },
      },
      y: WEEKDAY_SCALE,
    },
    color: intensityColor,
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as CalendarRow
        return `${LONG_DAY.format(row.date)}: ${formatValue(row.value, valueKind)}`
      },
    },
  } as never)
}

export function punchcardDefinition(context: DrawContext) {
  const { valueKind } = context
  const { rows } = toPunchcard(context.result, context.reduction)
  return defineChart({
    marks: [cell(rows, { x: "hourLabel", y: "weekdayLabel", key: "rowKey", color: "level" })],
    scales: {
      x: { scale: scaleBand<string>().domain(HOUR_LABELS).padding(0.08) },
      y: WEEKDAY_SCALE,
    },
    color: intensityColor,
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as PunchcardRow
        return `${row.weekdayLabel} ${row.hourLabel}:00 UTC: ${formatValue(row.value, valueKind)}`
      },
    },
  } as never)
}

interface BumpLineRow extends Omit<BumpRow, "rank"> {
  rank: number | null
}

/** A line breaks at a bucket its group has no value in, rather than bridging across it. */
function lineRowsOf(rows: readonly BumpRow[], buckets: readonly string[]): BumpLineRow[] {
  const byLabel = new Map<string, BumpRow[]>()
  for (const row of rows) byLabel.set(row.label, [...(byLabel.get(row.label) ?? []), row])
  return [...byLabel.values()].flatMap((own) => {
    const ranks = new Map(own.map((row) => [row.bucket, row]))
    const first = own[0]
    const last = own.at(-1)
    if (!first || !last) return []
    const span = buckets.slice(buckets.indexOf(first.bucket), buckets.indexOf(last.bucket) + 1)
    return span.map(
      (bucket): BumpLineRow =>
        ranks.get(bucket) ?? {
          ...first,
          rowKey: `${first.label}|gap|${bucket}`,
          bucket,
          date: parseBucket(bucket),
          rank: null,
        },
    )
  })
}

export function bumpDefinition(context: DrawContext) {
  const { grain, valueKind } = context
  const rows = toBump(context.series).filter((row) => !context.hidden.includes(row.label))
  const every = toBump(context.series)
  const labels = [...new Set(every.map((row) => row.label))]
  const places = Math.max(1, ...every.map((row) => row.rank))
  const lastOf = new Map(rows.map((row) => [row.label, row]))
  return defineChart({
    marks: [
      lineY(lineRowsOf(rows, context.bucketLabels), {
        x: "date",
        y: "rank",
        key: "rowKey",
        color: "label",
      }),
      dot(rows, { x: "date", y: "rank", key: "rowKey", r: 3, color: "label" }),
      text([...lastOf.values()], {
        x: "date",
        y: "rank",
        text: "label",
        dx: 8,
        anchor: "start",
        fill: "currentColor",
        fontSize: 11,
      }),
    ],
    scales: {
      x: { scale: scaleUtc },
      y: {
        // First place on top: the domain runs from the last place down to the first.
        scale: scaleLinear().domain([places + 0.3, 0.7]),
        axis: {
          ticks: {
            values: Array.from({ length: places }, (_, index) => index + 1),
            format: (value: unknown) => String(value),
          },
        },
      },
    },
    margin: { right: 88 },
    color: seriesColorScale(labels, context.hidden, context.setHidden),
    focus: "group-x",
    maxFocusDistance: Number.POSITIVE_INFINITY,
    tooltip: {
      ...chartTooltip,
      formatGroup(points: readonly { datum: unknown }[]) {
        const ranked = points
          .map((point) => point.datum as BumpRow)
          .filter((row) => row.rank !== null)
          .toSorted((left, right) => left.rank - right.rank)
        return [
          formatBucket(ranked[0]?.bucket ?? null, grain),
          ...ranked.map((row) => `${row.rank}. ${row.label}: ${formatValue(row.value, valueKind)}`),
        ].join("\n")
      },
      format(point: { datum: unknown }) {
        const row = point.datum as BumpRow
        return `${row.rank}. ${row.label}: ${formatValue(row.value, valueKind)}`
      },
    },
  } as never)
}

/** A period's own days, read from its answer; the query names only the current one. */
function periodLabel(result: MetricResult, fallback: string): string {
  const buckets = [
    ...new Set(result.points.flatMap((point) => (point.bucket === null ? [] : [point.bucket]))),
  ].toSorted((left, right) => parseBucket(left).getTime() - parseBucket(right).getTime())
  const first = buckets[0]
  const last = buckets.at(-1)
  if (first === undefined || last === undefined) return fallback
  return `${formatBucket(first, "day")} – ${formatBucket(last, "day")}`
}

interface SlopeEnd extends SlopeRow {
  rowKey: string
  period: string
  value: number
}

const signedPercent = (change: number) =>
  `${change >= 0 ? "+" : "−"}${(Math.abs(change) * 100).toFixed(1)}%`

export function slopeDefinition(context: DrawContext) {
  const { result, comparison, reduction, grain, valueKind } = context
  const rows = comparison ? toSlope(result, comparison, reduction, context.options.topN) : []
  const before = comparison ? periodLabel(comparison, "Previous") : "Previous"
  const after = periodLabel(result, "Current")
  const labels = rows.map((row) => row.label)
  const visible = rows.filter((row) => !context.hidden.includes(row.label))
  const ends = (period: string, valueOf: (row: SlopeRow) => number | null): SlopeEnd[] =>
    visible.flatMap((row) => {
      const value = valueOf(row)
      return value === null ? [] : [{ ...row, rowKey: `${row.key}|${period}`, period, value }]
    })
  const starts = ends(before, (row) => row.previous)
  const finishes = ends(after, (row) => row.current)
  const spans = visible.flatMap((row) =>
    row.previous === null || row.current === null
      ? []
      : [{ ...row, from: before, to: after, y1: row.previous, y2: row.current }],
  )
  const rightText = (row: SlopeEnd) => {
    const value = formatValue(row.value, valueKind)
    return row.change === null
      ? `${row.label} ${value}`
      : `${row.label} ${value} (${signedPercent(row.change)})`
  }
  return defineChart({
    marks: [
      link(spans, { x1: "from", x2: "to", y1: "y1", y2: "y2", key: "key", color: "label" }),
      dot([...starts, ...finishes], {
        x: "period",
        y: "value",
        key: "rowKey",
        r: 3.5,
        color: "label",
      }),
      text(starts, {
        x: "period",
        y: "value",
        text: (row: SlopeEnd) => formatValue(row.value, valueKind),
        dx: -8,
        anchor: "end",
        fill: "currentColor",
        fontSize: 11,
      }),
      text(finishes, {
        x: "period",
        y: "value",
        text: rightText,
        dx: 8,
        anchor: "start",
        fill: "currentColor",
        fontSize: 11,
      }),
    ],
    scales: {
      // The padding leaves room beside each position for what is written there.
      x: { scale: scalePoint<string>().domain([before, after]).padding(0.45) },
      y: {
        scale: scaleLinear,
        nice: true,
        grid: true,
        axis: {
          label: reductionLabel(reduction, grain),
          ...valueTicks(valueKind),
        },
      },
    },
    color: seriesColorScale(labels, context.hidden, context.setHidden),
    focus: "nearest",
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as SlopeEnd
        const change = row.change === null ? "" : ` (${signedPercent(row.change)})`
        return `${row.label}\n${before}: ${formatValue(row.previous, valueKind)}\n${after}: ${formatValue(row.current, valueKind)}${change}`
      },
    },
  } as never)
}

export const timePatternKinds: ChartKindDefinition[] = [
  {
    id: "calendar",
    label: "Calendar",
    family: "pattern",
    order: { series: 60 },
    when: (context) =>
      isUngrouped(context) &&
      grainOf(context.result, context.query) === "day" &&
      bucketCount(context.result) >= MINIMUM_CALENDAR_DAYS,
    height: () => CALENDAR_HEIGHT,
    draw: calendarDefinition,
    notice: ({ result, valueKind }) =>
      // Not "darker": on the dark theme the strongest colour is the brightest.
      `A stronger colour is more; the highest day is ${formatValue(toCalendar(result).maximum, valueKind)}.`,
  },
  {
    id: "punchcard",
    label: "Punchcard",
    family: "pattern",
    order: { series: 70 },
    // A cell combines several points, so there is none to inspect.
    select: false,
    when: (context) =>
      isUngrouped(context) &&
      grainOf(context.result, context.query) === "hour" &&
      bucketCount(context.result) >= MINIMUM_PUNCHCARD_HOURS,
    height: () => PUNCHCARD_HEIGHT,
    draw: punchcardDefinition,
    notice: ({ result, reduction }) => {
      const { weeks } = toPunchcard(result, reduction)
      const rule = reduction === "sum" ? "total" : "average"
      return `Hours are UTC. Each cell is the ${rule} over up to ${weeks} ${weeks === 1 ? "week" : "weeks"}.`
    },
  },
  {
    id: "bump",
    label: "Bump",
    family: "trend",
    order: { "grouped-series": 90 },
    defaultTopN: BUMP_DEFAULT_SERIES,
    when: ({ result }) => {
      const groups = new Set(result.points.map((point) => JSON.stringify(point.group)))
      return groups.size >= 2 && bucketCount(result) >= 2
    },
    draw: bumpDefinition,
  },
  {
    id: "slope",
    label: "Slope",
    family: "compare",
    order: { "grouped-series": 100, values: 30 },
    select: false,
    requires: () => ({ comparison: true }),
    when: ({ result }) =>
      new Set(result.points.map((point) => JSON.stringify(point.group))).size >= 2,
    draw: slopeDefinition,
  },
]
