import type { MetricQuery, MetricResult, Reduction, TimeGrain } from "@kansoku-ui/api"
import { ruleY, text } from "@tanstack/charts"
import { tooltip } from "@tanstack/charts/tooltip"
import { portal } from "@tanstack/charts/tooltip/portal"

import { formatValue, type ValueKind } from "../format"
import type { ChartOptions } from "../options"
import type { Series } from "../transform/series"

/** One positional row: a series at a bucket. Rows with a null value draw a gap. */
export interface SeriesRow {
  rowKey: string
  seriesKey: string
  label: string
  bucket: string
  date: Date
  value: number | null
  series: Series
  pointIndex: number
}

export interface DefinitionContext {
  series: readonly Series[]
  rows: readonly SeriesRow[]
  bucketLabels: readonly string[]
  options: ChartOptions & { comparisonSeries?: readonly Series[] }
  /** The dimension small multiples split on, when there is one. */
  facetBy?: string | undefined
  grain: TimeGrain | undefined
  valueKind: ValueKind
  /** A moving average's rows, drawn over the series; absent when none was asked for. */
  averageRows?: readonly SeriesRow[]
  /** Labels of the series the legend has hidden. */
  hidden: readonly string[]
  setHidden: (next: string[]) => void
}

/** What a kind draws from: the series and options, and the answer they came from. */
export interface DrawContext extends DefinitionContext {
  result: MetricResult
  query?: MetricQuery | undefined
  /** The previous period's answer, when the screen has loaded one. */
  comparison?: MetricResult | undefined
  width: number
  height: number
  /** How this answer collapses to one number per group over the range. */
  reduction: Reduction
  /** Whether group values may be added up: each event falls in exactly one. */
  additive: boolean
}

export function rowsOf(series: readonly Series[]): SeriesRow[] {
  return series.flatMap((one) =>
    one.points.flatMap((point, pointIndex) =>
      point.bucket === null || point.date === null
        ? []
        : [
            {
              rowKey: `${one.key}|${point.bucket}`,
              seriesKey: one.key,
              label: one.label,
              bucket: point.bucket,
              date: point.date,
              value: point.value,
              series: one,
              pointIndex,
            },
          ],
    ),
  )
}

/** Past this, an axis's own ticks are whole already, and asking for more would only crowd it. */
const SMALL_COUNT = 10

/**
 * An axis's ticks, formatted for its kind. Pass `rows` only on an axis that includes zero: a small
 * count of whole numbers then gets whole ticks, because asking for no more ticks than the highest
 * value rules out a step below one.
 */
export const valueTicks = (kind: ValueKind, rows?: readonly { value: number | null }[]) => {
  const values = (rows ?? []).flatMap((row) => (row.value === null ? [] : [row.value]))
  const top = Math.max(1, ...values)
  const smallAndWhole =
    kind === "count" && values.length > 0 && top <= SMALL_COUNT && values.every(Number.isInteger)
  return {
    ticks: {
      ...(smallAndWhole ? { count: top } : {}),
      format: (value: unknown) => formatValue(Number(value), kind),
    },
  }
}

/** Horizontal rules, each with its label placed above the rule at `labelX`. */
export function referenceMarks<X>(options: ChartOptions, labelX: X | undefined) {
  const lines = options.referenceLines ?? []
  if (lines.length === 0) return []
  const labelled = labelX === undefined ? [] : lines.filter((line) => line.label)
  return [
    ruleY(lines, {
      y: "value",
      stroke: "currentColor",
      strokeDasharray: "4 2",
      strokeOpacity: 0.6,
    }),
    ...(labelled.length === 0
      ? []
      : [
          text(labelled, {
            x: () => labelX as never,
            y: "value",
            text: (line) => line.label ?? "",
            anchor: "end",
            dy: -6,
            fill: "currentColor",
            fontSize: 11,
          }),
        ]),
  ]
}

export const chartTooltip = { use: tooltip, portal }
