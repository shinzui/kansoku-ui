import { barX, cell, defineChart, ruleX, text } from "@tanstack/charts"
import { pie, polar, radialArc } from "@tanstack/charts/polar"
import { scaleBand } from "@tanstack/charts/scales/band"
import { scaleLinear } from "@tanstack/charts/scales/linear"

import { formatBucket, formatValue } from "../format"
import { seriesColor, seriesColorScale } from "../interactions"
import type { ChartKindDefinition } from "../registry"
import type { Series } from "../transform/series"
import { chartTooltip, type DefinitionContext, type SeriesRow, valueTicks } from "./shared"

const INTENSITY_LEVELS = Array.from({ length: 10 }, (_, index) => String(index))

/**
 * Paint that follows the theme: `color-mix` with a token rather than a D3 colour scale, which needs
 * concrete colours and would not follow the light and dark toggle. A mark's `fill` is static, so a
 * share maps to one of ten levels of an ordinal colour scale.
 */
export function intensityLevel(share: number): string {
  return String(Math.min(9, Math.floor(Math.max(0, Math.min(1, share)) * 10)))
}

export const intensityColor = {
  domain: INTENSITY_LEVELS,
  range: INTENSITY_LEVELS.map(
    (level) => `color-mix(in oklch, var(--ts-chart-1) ${10 + Number(level) * 10}%, transparent)`,
  ),
}

export function heatmapDefinition(context: DefinitionContext) {
  const { grain, valueKind } = context
  const present = context.rows.filter((row) => row.value !== null)
  const maximum = Math.max(1, ...present.map((row) => row.value ?? 0))
  return defineChart({
    marks: [
      cell(present, {
        x: "bucket",
        y: "label",
        key: "rowKey",
        color: (row: SeriesRow) => intensityLevel((row.value ?? 0) / maximum),
      }),
    ],
    scales: {
      x: {
        // An instance, because a factory's domain is inferred from the cells, and absent cells
        // would leave buckets out of time order.
        scale: scaleBand<string>().domain(context.bucketLabels).padding(0.05),
        axis: { ticks: { format: (value: unknown) => formatBucket(String(value), grain) } },
      },
      y: { scale: () => scaleBand<string>().padding(0.05) },
    },
    color: intensityColor,
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as SeriesRow
        return `${formatBucket(row.bucket, grain)}\n${row.label}: ${formatValue(row.value, valueKind)}`
      },
    },
  } as never)
}

export interface ValueRow {
  key: string
  label: string
  value: number
  series: Series
}

/** One value per series, for an unbucketed answer, ranked descending. */
export function valueRows(series: readonly Series[]): ValueRow[] {
  return series
    .map((one) => ({
      key: one.key,
      label: one.label,
      value: one.points[0]?.value ?? 0,
      series: one,
    }))
    .toSorted((left, right) => right.value - left.value)
}

const LABEL_LENGTH = 20
const DATA_LABEL_MARGIN = 56

function shortLabel(label: string): string {
  return label.length > LABEL_LENGTH ? `${label.slice(0, LABEL_LENGTH - 1)}…` : label
}

export function barDefinition(context: DefinitionContext) {
  const { valueKind, options } = context
  const rows = valueRows(context.series)
  return defineChart({
    marks: [
      barX(rows, { x: "value", y: "label", key: "key", fill: seriesColor(0) }),
      ruleX([0]),
      ...(options.dataLabels
        ? [
            text(rows, {
              x: "value",
              y: "label",
              text: (row) => formatValue(row.value, valueKind),
              dx: 4,
              anchor: "start",
              fill: "currentColor",
            }),
          ]
        : []),
    ],
    scales: {
      x: { scale: scaleLinear, nice: true, grid: true, axis: valueTicks(valueKind, context.rows) },
      y: {
        scale: () => scaleBand<string>().padding(0.2),
        // A long name would take the plot's width from the bars; the tooltip has all of it.
        axis: { ticks: { format: (value: unknown) => shortLabel(String(value)) } },
      },
    },
    // Room past the longest bar for its value, which sits at the end of it.
    ...(options.dataLabels ? { margin: { right: DATA_LABEL_MARGIN } } : {}),
    focus: "nearest",
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as ValueRow
        return `${row.label}: ${formatValue(row.value, valueKind)}`
      },
    },
  } as never)
}

export const DONUT_WARNING_SLICES = 6

export function donutDefinition(context: DefinitionContext) {
  const { valueKind } = context
  const rows = valueRows(context.series)
  const slices = pie(rows, { value: "value", gapAngle: 0.01 })
  const labels = rows.map((row) => row.label)
  return defineChart({
    marks: [
      polar({
        inset: 8,
        marks: [
          radialArc(slices, {
            innerRadius: ({ radius }: { radius: number }) => radius * 0.6,
            color: "label",
            key: "key",
          } as never),
        ],
        scales: { angle: null, radius: null },
      }),
    ],
    scales: { x: null, y: null },
    color: seriesColorScale(labels, context.hidden, context.setHidden),
    guides: false,
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as ValueRow
        return `${row.label}: ${formatValue(row.value, valueKind)}`
      },
    },
  } as never)
}

export const categoricalKinds: ChartKindDefinition[] = [
  {
    id: "heatmap",
    label: "Heatmap",
    family: "pattern",
    order: { "grouped-series": 80, measures: 80, lifecycle: 80 },
    draw: heatmapDefinition,
  },
  {
    id: "bar",
    label: "Bar",
    family: "compare",
    order: { values: 10 },
    draw: barDefinition,
  },
  {
    id: "donut",
    label: "Donut",
    family: "share",
    order: { values: 20 },
    draw: donutDefinition,
    notice: ({ series }) =>
      series.length > DONUT_WARNING_SLICES
        ? `${series.length} slices are hard to compare; a bar chart may read better`
        : null,
  },
]
