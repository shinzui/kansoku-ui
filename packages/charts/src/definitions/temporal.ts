import {
  areaY,
  barY,
  defineChart,
  dot,
  facet,
  group,
  lineY,
  ruleY,
  stack,
  text,
} from "@tanstack/charts"
import { scaleBand } from "@tanstack/charts/scales/band"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { scaleUtc } from "d3-scale"

import { formatBucket, formatValue, groupValueLabel } from "../format"
import { seriesColorScale } from "../interactions"
import type { ChartKind } from "../kinds"
import type { ChartKindDefinition } from "../registry"
import {
  chartTooltip,
  type DefinitionContext,
  referenceMarks,
  type SeriesRow,
  valueTicks,
} from "./shared"

export type TemporalKind = Extract<
  ChartKind,
  | "line"
  | "area"
  | "area-stacked"
  | "area-normalized"
  | "column"
  | "column-stacked"
  | "column-normalized"
>

const isBand = (kind: TemporalKind) => kind.startsWith("column")
const isNormalized = (kind: TemporalKind) => kind.endsWith("normalized")

function comparisonRows(context: DefinitionContext, kind: TemporalKind): SeriesRow[] {
  const comparison = context.options.comparisonSeries
  if (!comparison || (kind !== "line" && kind !== "area" && kind !== "column")) return []
  const labels = new Set(context.series.map((series) => series.label))
  // An ungrouped answer is one series, whatever each period's metric is called.
  const both = context.series.length === 1 && comparison.length === 1
  const buckets = [...new Set(context.rows.map((row) => row.bucket))]
  const dates = new Map(context.rows.map((row) => [row.bucket, row.date]))
  return comparison.flatMap((series) =>
    both || labels.has(series.label)
      ? series.points.flatMap((point, index) => {
          // Aligned by position: the previous period's nth bucket over this period's nth.
          const bucket = buckets[index]
          const date = bucket === undefined ? undefined : dates.get(bucket)
          return bucket === undefined || date === undefined
            ? []
            : [
                {
                  rowKey: `comparison|${series.key}|${bucket}`,
                  seriesKey: series.key,
                  label: series.label,
                  bucket,
                  date,
                  value: point.value,
                  series,
                  pointIndex: index,
                },
              ]
        })
      : [],
  )
}

export function temporalMarks(
  kind: TemporalKind,
  rows: readonly SeriesRow[],
  context: DefinitionContext,
) {
  const order = context.series.map((series) => series.label)
  const multi = order.length > 1
  // `color` alone partitions the series: a separate `z` would make the legend's toggles paint-only.
  const colored = multi ? { color: "label" as const } : {}
  switch (kind) {
    case "line":
      return [
        lineY(rows, { x: "date", y: "value", key: "rowKey", ...colored }),
        ...(context.options.points
          ? [dot(rows, { x: "date", y: "value", key: "rowKey", r: 2.5, ...colored })]
          : []),
      ]
    case "area":
      return [
        areaY(rows, {
          x: "date",
          // From the zero baseline: a bare `y` would stack the layers.
          y1: () => 0,
          y2: "value",
          key: "rowKey",
          fillOpacity: 0.25,
          ...colored,
        }),
        lineY(rows, { x: "date", y: "value", key: "rowKey", ...colored }),
      ]
    case "area-stacked":
      return [
        areaY(rows, {
          x: "date",
          y: "value",
          key: "rowKey",
          fillOpacity: 0.8,
          layout: stack({ order }),
          ...colored,
        }),
        ruleY([0]),
      ]
    case "area-normalized":
      return [
        areaY(rows, {
          x: "date",
          y: "value",
          key: "rowKey",
          fillOpacity: 0.8,
          layout: stack({ order, offset: "normalize" }),
          ...colored,
        }),
        ruleY([0]),
      ]
    case "column":
      return [
        // A gap has nothing to draw, and nothing for the keyboard to land on.
        barY(
          rows.filter((row) => row.value !== null),
          {
            x: "bucket",
            y: "value",
            key: "rowKey",
            ...(multi ? { layout: group() } : {}),
            ...colored,
          },
        ),
        ruleY([0]),
        ...dataLabels(rows, context),
      ]
    case "column-stacked":
      return [
        barY(rows, {
          x: "bucket",
          y: "value",
          key: "rowKey",
          layout: stack({ order }),
          ...colored,
        }),
        ruleY([0]),
      ]
    case "column-normalized":
      return [
        barY(rows, {
          x: "bucket",
          y: "value",
          key: "rowKey",
          layout: stack({ order, offset: "normalize" }),
          ...colored,
        }),
        ruleY([0]),
      ]
  }
}

function dataLabels(rows: readonly SeriesRow[], context: DefinitionContext) {
  if (!context.options.dataLabels) return []
  return [
    text(
      rows.filter((row) => row.value !== null),
      {
        x: "bucket",
        y: "value",
        text: (row) => formatValue(row.value, context.valueKind),
        dy: -6,
        fill: "currentColor",
        anchor: "middle",
      },
    ),
  ]
}

function scalesOf(kind: TemporalKind, context: DefinitionContext) {
  const { grain, valueKind } = context
  const y = {
    scale: scaleLinear,
    nice: true,
    grid: true,
    axis: valueTicks(isNormalized(kind) ? "ratio" : valueKind),
  }
  return isBand(kind)
    ? {
        x: {
          // An instance, because a factory's domain is inferred from the rows: a gap in the top
          // series would leave buckets out of time order, and a brush refuses that.
          scale: scaleBand<string>().domain(context.bucketLabels).padding(0.15),
          axis: { ticks: { format: (value: unknown) => formatBucket(String(value), grain) } },
        },
        y,
      }
    : { x: { scale: scaleUtc, ...bucketTicks(context) }, y }
}

/**
 * A week or month label belongs on its bucket, not on the days a time scale prefers. Past a
 * chart's width in labels, the scale's own thinning is better.
 */
function bucketTicks({ grain, rows }: DefinitionContext) {
  if (grain !== "week" && grain !== "month") return {}
  const buckets = new Map(rows.map((row) => [row.date.getTime(), row.bucket]))
  if (buckets.size === 0 || buckets.size > 14) return {}
  return {
    axis: {
      ticks: {
        values: [...buckets.keys()].toSorted((a, b) => a - b).map((time) => new Date(time)),
        format: (value: unknown) =>
          formatBucket(buckets.get((value as Date).getTime()) ?? "", grain),
      },
    },
  }
}

function tooltipOf(context: DefinitionContext) {
  const { grain, valueKind } = context
  return {
    ...chartTooltip,
    formatGroup(points: readonly { datum: unknown }[]) {
      const rows = points.map((point) => point.datum as SeriesRow)
      const heading = rows[0] ? formatBucket(rows[0].bucket, grain) : ""
      return [
        heading,
        ...rows.map((row) => `${row.label}: ${formatValue(row.value, valueKind)}`),
      ].join("\n")
    },
    format(point: { datum: unknown }) {
      const row = point.datum as SeriesRow
      return `${formatBucket(row.bucket, grain)}\n${row.label}: ${formatValue(row.value, valueKind)}`
    },
  }
}

function comparisonMarks(kind: TemporalKind, context: DefinitionContext) {
  const rows = comparisonRows(context, kind)
  if (rows.length === 0) return []
  return [
    lineY(rows, {
      id: "comparison",
      x: isBand(kind) ? "bucket" : "date",
      y: "value",
      ...(context.series.length > 1 ? { color: "label" as const } : { stroke: "currentColor" }),
      strokeDasharray: "4 3",
      strokeOpacity: 0.75,
    }),
  ]
}

const MAX_FACETS = 12

/** Line, area, and column kinds; with `facet`, small multiples of the first grouping dimension. */
export function temporalDefinition(kind: TemporalKind, context: DefinitionContext) {
  const labels = context.series.map((series) => series.label)
  const color =
    labels.length > 1 ? { color: seriesColorScale(labels, context.hidden, context.setHidden) } : {}
  const focus = kind === "column" && labels.length > 1 ? {} : { focus: "group-x" as const }
  const lastRow = context.rows.at(-1)
  const labelX = lastRow ? (isBand(kind) ? lastRow.bucket : lastRow.date) : undefined
  const facetKey = context.options.facet ? context.facetBy : undefined
  if (facetKey) {
    const keyOf = (row: SeriesRow) => groupValueLabel(row.series.group[facetKey] ?? null)
    const values = new Set([...new Set(context.rows.map(keyOf))].slice(0, MAX_FACETS))
    const rows = context.rows.filter((row) => values.has(keyOf(row)))
    return defineChart({
      marks: [
        facet(rows, {
          by: keyOf,
          // Each cell keeps its own guides: a facet's scales are its own, not one shared axis.
          axes: "cell",
          label: (key) => String(key),
          chart: (cell) => ({
            marks: [...temporalMarks(kind, cell, context)],
            scales: scalesOf(kind, context),
          }),
        }),
      ],
      scales: { x: null, y: null },
      guides: false,
      tooltip: tooltipOf(context),
    } as never)
  }
  return defineChart({
    marks: [
      ...temporalMarks(kind, context.rows, context),
      ...comparisonMarks(kind, context),
      ...referenceMarks(context.options, labelX),
    ],
    scales: scalesOf(kind, context),
    ...color,
    ...focus,
    maxFocusDistance: Number.POSITIVE_INFINITY,
    tooltip: tooltipOf(context),
  } as never)
}

const GROUPED = (order: number) => ({
  "grouped-series": order,
  measures: order,
  lifecycle: order,
})

function temporalKind(
  id: TemporalKind,
  label: string,
  order: ChartKindDefinition["order"],
  extra: Pick<ChartKindDefinition, "fillMissing" | "dashedComparison"> = {},
): ChartKindDefinition {
  return {
    id,
    label,
    family: "trend",
    order,
    facet: true,
    brush: isBand(id) ? "band" : "time",
    draw: (context) => temporalDefinition(id, context),
    ...extra,
  }
}

export const temporalKinds: ChartKindDefinition[] = [
  temporalKind("line", "Line", { series: 10, ...GROUPED(10) }, { dashedComparison: true }),
  temporalKind("area", "Area", { series: 20, ...GROUPED(20) }, { dashedComparison: true }),
  temporalKind("area-stacked", "Stacked area", GROUPED(30), { fillMissing: "zero" }),
  temporalKind("area-normalized", "100% area", GROUPED(40), { fillMissing: "zero" }),
  temporalKind("column", "Column", { series: 50, ...GROUPED(50) }, { dashedComparison: true }),
  temporalKind("column-stacked", "Stacked column", GROUPED(60), { fillMissing: "zero" }),
  temporalKind("column-normalized", "100% column", GROUPED(70), { fillMissing: "zero" }),
]
