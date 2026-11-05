import { defineChart, dot, facet, ruleY, text } from "@tanstack/charts"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { scaleUtc } from "d3-scale"

import { formatBucket, formatValue, type ValueKind } from "../format"
import { seriesColor, seriesColorScale } from "../interactions"
import type { ChartKindDefinition } from "../registry"
import { toPanels } from "../transform/panels"
import { isScatterable, type ScatterRow, toScatter } from "../transform/scatter"
import { chartTooltip, type DrawContext, rowsOf, type SeriesRow, valueTicks } from "./shared"
import { temporalMarks } from "./temporal"

const PANEL_HEIGHT = 180
const LEGEND_HEIGHT = 48
const MAX_SCATTER_LABELS = 15
/** Fixed, not automatic: a margin fitted to each panel's ticks would misalign their time axes. */
const PANEL_MARGIN = { left: 64, right: 16, top: 4, bottom: 4 }
const LAST_PANEL_MARGIN = { ...PANEL_MARGIN, bottom: 24 }

interface PanelRow extends SeriesRow {
  panel: string
  valueKind: ValueKind
}

/** Stacked plots with their own y-axes and one time axis, never two scales on one plot. */
export function panelsDefinition(context: DrawContext) {
  const panels = toPanels(context.result, context.options, context.grain)
  const everySeries = panels.flatMap((panel) => panel.series)
  const labels = [...new Set(everySeries.map((series) => series.label))]
  const rows = panels.flatMap((panel) =>
    rowsOf(panel.series).map((row): PanelRow => ({
      ...row,
      rowKey: `${panel.title}|${row.rowKey}`,
      panel: panel.title,
      valueKind: panel.valueKind,
    })),
  )
  // Every panel spans the same days, so a date is at the same place in each.
  const times = rows.map((row) => row.date.getTime())
  const domain = [new Date(Math.min(...times)), new Date(Math.max(...times))]
  const visible = rows.filter((row) => !context.hidden.includes(row.label))
  const lastPanel = visible.at(-1)?.panel
  const colors = seriesColorScale(labels, context.hidden, context.setHidden)
  const { grain } = context
  return defineChart({
    marks: [
      facet(visible, {
        by: "panel",
        columns: 1,
        gap: 8,
        axes: "cell",
        label: (key: unknown) => String(key),
        chart: (cell: readonly PanelRow[], { key }: { key: unknown }) => ({
          marks: [...temporalMarks("line", cell, { ...context, series: everySeries }), ruleY([0])],
          scales: {
            x: {
              scale: scaleUtc().domain(domain),
              // One time axis: at the foot of the stack, under whichever panel is last.
              ...(key === lastPanel ? {} : { axis: false }),
            },
            y: {
              scale: scaleLinear,
              nice: true,
              grid: true,
              axis: valueTicks(cell[0]?.valueKind ?? "count"),
            },
          },
          margin: key === lastPanel ? LAST_PANEL_MARGIN : PANEL_MARGIN,
          color: { domain: colors.domain, range: colors.range },
        }),
      } as never),
    ],
    scales: { x: null, y: null },
    guides: false,
    color: colors,
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as PanelRow
        return `${formatBucket(row.bucket, grain)}\n${row.label}: ${formatValue(row.value, row.valueKind)}`
      },
    },
  } as never)
}

interface ScatterDatum extends ScatterRow {
  xText: string
  yText: string
}

/** Two metrics across the values of one dimension, each axis saying how it was reduced. */
export function scatterDefinition(context: DrawContext) {
  const { rows, x, y } = toScatter(context.result, context.options.partMeta)
  const data = rows.map((row): ScatterDatum => ({
    ...row,
    xText: formatValue(row.x, x.valueKind),
    yText: formatValue(row.y, y.valueKind),
  }))
  return defineChart({
    marks: [
      dot(data, { x: "x", y: "y", key: "key", r: 5, fill: seriesColor(0) }),
      ...(data.length <= MAX_SCATTER_LABELS
        ? [
            text(data, {
              x: "x",
              y: "y",
              text: "label",
              dx: 8,
              anchor: "start",
              fill: "currentColor",
              fontSize: 11,
            }),
          ]
        : []),
    ],
    scales: {
      x: {
        scale: scaleLinear,
        nice: true,
        grid: true,
        axis: { label: x.axisLabel, ...valueTicks(x.valueKind) },
      },
      y: {
        scale: scaleLinear,
        nice: true,
        grid: true,
        axis: { label: y.axisLabel, ...valueTicks(y.valueKind) },
      },
    },
    focus: "nearest",
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as ScatterDatum
        return `${row.label}\n${x.axisLabel}: ${row.xText}\n${y.axisLabel}: ${row.yText}`
      },
    },
  } as never)
}

export const multiMeasureKinds: ChartKindDefinition[] = [
  {
    id: "panels",
    label: "Panels",
    family: "trend",
    order: { measures: 5, "composed-metrics": 10 },
    draw: panelsDefinition,
    height: (result, minimum) => {
      const measures = new Set(
        result.points.map((point) => point.group.measure ?? point.group["@metric"]),
      )
      // Two value kinds at most for a stickiness answer; a composed answer has one per part.
      const count = result.points.some((point) => point.group["@metric"] !== undefined)
        ? measures.size
        : Math.min(2, measures.size)
      return Math.max(minimum, count * PANEL_HEIGHT + LEGEND_HEIGHT)
    },
  },
  {
    id: "scatter",
    label: "Scatter",
    family: "compare",
    order: { "composed-metrics": 20 },
    when: ({ result }) => isScatterable(result),
    select: false,
    draw: scatterDefinition,
    notice: ({ result, options }) => {
      const { dropped } = toScatter(result, options.partMeta)
      return dropped > 0
        ? `${dropped} ${dropped === 1 ? "group lacks" : "groups lack"} one of the two metrics and ${dropped === 1 ? "is" : "are"} not drawn`
        : null
    },
  },
]
