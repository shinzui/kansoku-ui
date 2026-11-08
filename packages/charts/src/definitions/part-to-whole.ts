import { isAdditiveAcrossGroups, type MetricResult } from "@kansoku-ui/api"
import { barY, defineChart, lineY, link, ruleY, stack, text } from "@tanstack/charts"
import { treemap, type TreemapNode } from "@tanstack/charts/hierarchy/treemap"
import { scaleBand } from "@tanstack/charts/scales/band"
import { scaleLinear } from "@tanstack/charts/scales/linear"

import { partKeyOf } from "../compose"
import { formatBucket, formatValue } from "../format"
import { dimensionsOf } from "../group-keys"
import { seriesColor, seriesColorScale } from "../interactions"
import type { ChartKindDefinition, KindContext } from "../registry"
import { shapeOf } from "../shape"
import {
  contributionWaterfall,
  type LifecycleNet,
  type LifecycleRow,
  lifecycleWaterfall,
  toLifecycle,
  toTreemap,
  type TreemapDatum,
  type WaterfallRow,
} from "../transform/part-to-whole"
import { reductionLabel } from "../transform/reduce"
import { chartTooltip, type DrawContext } from "./shared"

const isComposed = (result: MetricResult) => partKeyOf(result) !== undefined

/** A size, which a tile can show; a rate or a duration compares nothing as an area. */
function isMagnitude({ query }: KindContext): boolean {
  if (!query) return true
  if (query.route === "conversion") return false
  if (query.route === "sessions") {
    return query.measure === undefined || query.measure === "count"
  }
  if (query.route === "custom") {
    return (
      query.metric === undefined &&
      query.aggregation !== "average" &&
      query.aggregation !== "percentile" &&
      query.aggregation !== "ratio"
    )
  }
  return true
}

function treemapNotice(context: DrawContext): string | null {
  const { nodes, dropped } = toTreemap(context.result, context.reduction, context.options.topN)
  const bucketed = context.result.points.some((point) => point.bucket !== null)
  const notes = [
    ...(bucketed && nodes.length > 0
      ? [`Each tile is the ${reductionLabel(context.reduction, context.grain)} over the range.`]
      : []),
    ...(context.additive
      ? []
      : ["Groups can overlap, so tiles compare sizes and do not sum to a whole."]),
    ...(dropped > 0
      ? [`${dropped} ${dropped === 1 ? "group" : "groups"} with no positive value not drawn.`]
      : []),
  ]
  return notes.length > 0 ? notes.join(" ") : null
}

export function treemapDefinition(context: DrawContext) {
  const { valueKind } = context
  const { nodes } = toTreemap(context.result, context.reduction, context.options.topN)
  const leaves = nodes.filter((node) => node.value !== null)
  const tops = [...new Set(leaves.map((leaf) => leaf.top))]
  const visibleTops = new Set(tops.filter((top) => !context.hidden.includes(top)))
  const visible = nodes.filter((node) => node.parentId === null || visibleTops.has(node.top))
  return defineChart({
    marks: [
      treemap(visible, {
        nodeId: "id",
        parentId: "parentId",
        value: (node: TreemapDatum) => node.value,
        paddingInner: 2,
        // Inside the plot by a pixel: in @tanstack/charts 1.1.0 a tile ending a rounding error past
        // the edge throws, and takes the result panel with it. 1.2.0 fixes that at the source.
        paddingOuter: 1,
        color: (node: TreemapNode<TreemapDatum>) => node.data?.top,
        label: (node: TreemapNode<TreemapDatum>) =>
          node.data && node.external
            ? `${node.data.label} ${formatValue(node.data.value, valueKind)}`
            : null,
        labelFill: "var(--background)",
      } as never),
    ],
    scales: { x: null, y: null },
    guides: false,
    color: seriesColorScale(tops, context.hidden, context.setHidden),
    focus: "nearest",
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const datum = (point.datum as TreemapNode<TreemapDatum>).data
        if (!datum) return ""
        const path = datum.top === datum.label ? datum.label : `${datum.top} › ${datum.label}`
        return `${path}: ${formatValue(datum.value, valueKind)} (${formatValue(datum.share, "ratio")})`
      },
    },
  } as never)
}

/** What a stack cannot hide: every status keeps its colour, in the order they tell the story. */
const STATUSES = ["returning", "new", "resurrecting", "dormant"]
const STATUS_LABELS: Readonly<Record<string, string>> = {
  new: "New",
  returning: "Returning",
  resurrecting: "Resurrecting",
  dormant: "Dormant",
}

const signedCount = (value: number) => {
  const text = formatValue(Math.abs(value), "count")
  return value >= 0 ? `+${text}` : `−${text}`
}

export function divergingDefinition(context: DrawContext) {
  const { grain } = context
  const { rows, net } = toLifecycle(context.result)
  const byBucket = new Map<string, LifecycleRow[]>()
  for (const row of rows) byBucket.set(row.bucket, [...(byBucket.get(row.bucket) ?? []), row])
  const netOf = new Map(net.map((row) => [row.bucket, row.net]))
  const textOf = (bucket: string) =>
    [
      formatBucket(bucket, grain),
      ...["new", "returning", "resurrecting", "dormant"].map(
        (status) =>
          // A count, always: dormant is below the axis only because it is a loss.
          `${STATUS_LABELS[status]} ${formatValue(
            byBucket.get(bucket)?.find((row) => row.status === status)?.value ?? null,
            "count",
          )}`,
      ),
      `Net ${signedCount(netOf.get(bucket) ?? 0)}`,
    ].join("\n")
  return defineChart({
    marks: [
      barY(rows, {
        x: "bucket",
        y: "signed",
        key: "rowKey",
        color: "status",
        layout: stack({ order: STATUSES }),
      }),
      ruleY([0]),
      lineY(net, {
        id: "net",
        x: "bucket",
        y: "net",
        key: "rowKey",
        stroke: "currentColor",
        strokeWidth: 2,
      }),
    ],
    scales: {
      x: {
        // An instance, because a factory's domain is inferred from the rows.
        scale: scaleBand<string>().domain(context.bucketLabels).padding(0.15),
        axis: { ticks: { format: (value: unknown) => formatBucket(String(value), grain) } },
      },
      y: {
        scale: scaleLinear,
        nice: true,
        grid: true,
        axis: {
          ticks: { format: (value: unknown) => formatValue(Math.abs(Number(value)), "count") },
        },
      },
    },
    color: seriesColorScale(STATUSES, context.hidden, context.setHidden),
    focus: "group-x",
    maxFocusDistance: Number.POSITIVE_INFINITY,
    tooltip: {
      ...chartTooltip,
      formatGroup(points: readonly { datum: unknown }[]) {
        const first = points[0]?.datum as LifecycleRow | LifecycleNet | undefined
        return first ? textOf(first.bucket) : ""
      },
      format(point: { datum: unknown }) {
        return textOf((point.datum as LifecycleRow | LifecycleNet).bucket)
      },
    },
  } as never)
}

const INCREASE = seriesColor(2)
const DECREASE = seriesColor(1)
const TOTAL = "color-mix(in oklch, var(--foreground) 45%, transparent)"

function waterfallRows({ result, query, comparison, options }: DrawContext): WaterfallRow[] {
  if (shapeOf(result, query) === "lifecycle") return lifecycleWaterfall(result)
  return comparison ? contributionWaterfall(result, comparison, options.topN ?? undefined) : []
}

export function waterfallDefinition(context: DrawContext) {
  const { valueKind } = context
  const rows = waterfallRows(context)
  const connectors = rows.slice(0, -1).map((row, index) => ({
    key: row.key,
    from: row.label,
    to: rows[index + 1]?.label ?? row.label,
    level: row.end,
  }))
  const labelOf = (row: WaterfallRow) => {
    if (row.kind === "total") return formatValue(row.end, valueKind)
    const text = formatValue(Math.abs(row.delta), valueKind)
    return row.delta >= 0 ? `+${text}` : `−${text}`
  }
  return defineChart({
    marks: [
      ruleY([0]),
      link(connectors, {
        x1: "from",
        x2: "to",
        y1: "level",
        y2: "level",
        stroke: "currentColor",
        strokeOpacity: 0.4,
      }),
      barY(rows, { x: "label", y1: "start", y2: "end", key: "key", color: "kind" }),
      // Direction never rests on colour alone.
      text(rows, {
        x: "label",
        y: (row: WaterfallRow) => Math.max(row.start, row.end),
        text: labelOf,
        dy: -8,
        anchor: "middle",
        fill: "currentColor",
        fontSize: 11,
      }),
    ],
    scales: {
      x: {
        scale: scaleBand<string>()
          .domain(rows.map((row) => row.label))
          .padding(0.25),
      },
      y: {
        scale: scaleLinear,
        nice: true,
        grid: true,
        axis: { ticks: { format: (value: unknown) => formatValue(Number(value), valueKind) } },
      },
    },
    color: { domain: ["increase", "decrease", "total"], range: [INCREASE, DECREASE, TOTAL] },
    focus: "nearest",
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as WaterfallRow
        return `${row.label}: ${labelOf(row)}`
      },
    },
  } as never)
}

export const partToWholeKinds: ChartKindDefinition[] = [
  {
    id: "treemap",
    label: "Treemap",
    family: "share",
    order: { "grouped-series": 110, values: 25 },
    select: false,
    when: (context) => {
      const { result } = context
      const dimensions = dimensionsOf(result).length
      if (isComposed(result) || dimensions < 1 || dimensions > 2 || !isMagnitude(context)) {
        return false
      }
      const leaves = toTreemap(result, "sum").nodes.filter((node) => node.value !== null)
      return leaves.length >= 2
    },
    draw: treemapDefinition,
    notice: treemapNotice,
  },
  {
    id: "diverging",
    label: "Diverging",
    family: "change",
    order: { lifecycle: 5 },
    brush: "band",
    when: ({ result }) => !isComposed(result) && dimensionsOf(result).length === 0,
    draw: divergingDefinition,
  },
  {
    id: "waterfall",
    label: "Waterfall",
    family: "change",
    order: { lifecycle: 95, "grouped-series": 120, values: 40 },
    select: false,
    requires: ({ result, query }) =>
      shapeOf(result, query) === "lifecycle" ? {} : { comparison: true },
    when: ({ result, query }) => {
      if (isComposed(result)) return false
      const dimensions = dimensionsOf(result).length
      if (shapeOf(result, query) === "lifecycle") return dimensions === 0
      // The steps must add up, which holds only where each event falls in exactly one group.
      return dimensions === 1 && (query ? isAdditiveAcrossGroups(query) : true)
    },
    draw: waterfallDefinition,
    notice: ({ result, query }) =>
      shapeOf(result, query) === "lifecycle" ? "Returning users neither join nor leave." : null,
  },
]
