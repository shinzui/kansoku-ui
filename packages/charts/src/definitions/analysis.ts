import type { MetricPoint, MetricResult } from "@kansoku-ui/api"
import {
  barY,
  cell,
  defineChart,
  facet,
  group,
  link,
  lineY,
  rect,
  ruleY,
  text,
} from "@tanstack/charts"
import { sankeyDiagram } from "@tanstack/charts/network/sankey"
import { scaleBand } from "@tanstack/charts/scales/band"
import { scaleLinear } from "@tanstack/charts/scales/linear"

import { formatValue } from "../format"
import { seriesColorScale } from "../interactions"
import type { ChartKindDefinition } from "../registry"
import { toFlow } from "../transform/flow"
import { type FunnelSeries, toFunnelSteps } from "../transform/funnel"
import { type RetentionCell, type RetentionMatrix, toRetentionMatrix } from "../transform/retention"
import { toSeries } from "../transform/series"
import {
  toVariantSeries,
  type VariantConversion,
  type VariantDiagnostic,
} from "../transform/variants"
import { intensityColor, intensityLevel } from "./categorical"
import {
  chartTooltip,
  type DefinitionContext,
  type DrawContext,
  rowsOf,
  valueTicks,
} from "./shared"
import { temporalDefinition } from "./temporal"

interface FunnelRow {
  rowKey: string
  stepLabel: string
  group: string
  value: number
  label: string
  point: MetricPoint | null
}

function stepLabel(index: number, step: string, timing: string | null): string {
  return timing ? `${index}. ${step} (${timing})` : `${index}. ${step}`
}

function reachRows(funnels: readonly FunnelSeries[]): FunnelRow[] {
  const single = funnels.length === 1
  return funnels.flatMap((funnel) =>
    funnel.steps.flatMap((step) => {
      if (step.reached === null) return []
      const timing =
        step.p50Seconds === null ? null : `p50 ${formatValue(step.p50Seconds, "seconds")}`
      const share =
        step.index === 1 || step.fromPrevious === null
          ? formatValue(step.reached, "count")
          : `${formatValue(step.reached, "count")} · ${formatValue(step.fromPrevious, "ratio")}`
      return [
        {
          rowKey: `${funnel.group}|${step.index}`,
          stepLabel: stepLabel(step.index, step.step, single ? timing : null),
          group: funnel.group,
          value: step.reached,
          label: share,
          point: step.point,
        },
      ]
    }),
  )
}

/** Timing answers have no counts, so each step gets a p50 and a p90 bar in seconds. */
function timingRows(funnels: readonly FunnelSeries[]): FunnelRow[] {
  return funnels.flatMap((funnel) =>
    funnel.steps.flatMap((step) =>
      (
        [
          ["p50", step.p50Seconds],
          ["p90", step.p90Seconds],
        ] as const
      ).flatMap(([measure, seconds]) =>
        seconds === null
          ? []
          : [
              {
                rowKey: `${funnel.group}|${step.index}|${measure}`,
                stepLabel: stepLabel(step.index, step.step, null),
                group: funnel.group ? `${funnel.group} · ${measure}` : measure,
                value: seconds,
                label: formatValue(seconds, "seconds"),
                point: null,
              },
            ],
      ),
    ),
  )
}

export function funnelDefinition(result: MetricResult, context: DefinitionContext) {
  const funnels = toFunnelSteps(result)
  const counted = funnels.some((funnel) => funnel.steps.some((step) => step.reached !== null))
  const rows = counted ? reachRows(funnels) : timingRows(funnels)
  const groups = [...new Set(rows.map((row) => row.group))]
  const multi = groups.length > 1
  const valueKind = counted ? "count" : "seconds"
  return defineChart({
    marks: [
      barY(rows, {
        x: "stepLabel",
        y: "value",
        key: "rowKey",
        ...(multi ? { color: "group" as const, layout: group() } : {}),
      }),
      ruleY([0]),
      ...(multi
        ? []
        : [
            text(rows, {
              x: "stepLabel",
              y: "value",
              text: "label",
              dy: -6,
              anchor: "middle",
              fill: "currentColor",
            }),
          ]),
    ],
    scales: {
      x: { scale: () => scaleBand<string>().padding(0.2) },
      y: { scale: scaleLinear, nice: true, grid: true, axis: valueTicks(valueKind) },
    },
    ...(multi ? { color: seriesColorScale(groups, context.hidden, context.setHidden) } : {}),
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as FunnelRow
        return `${row.group ? `${row.group}\n` : ""}${row.stepLabel}\n${row.label}`
      },
    },
  } as never)
}

const CELL_LABEL_MIN_WIDTH = 40
const CELL_LABEL_MIN_HEIGHT = 16
const MATRIX_ROW_HEIGHT = 20
const MATRIX_CHROME_HEIGHT = 48

/** Tall enough that every cohort's row can carry its percentage. */
export function retentionMatrixHeight(result: MetricResult, minimum: number): number {
  const cohorts = new Set(result.points.map((point) => point.group.cohort)).size
  return Math.max(minimum, MATRIX_CHROME_HEIGHT + cohorts * MATRIX_ROW_HEIGHT)
}

interface MatrixRow extends RetentionCell {
  rowKey: string
  group: string
  offsetLabel: string
}

function matrixMarks(rows: readonly MatrixRow[], labels: boolean, counts: boolean) {
  return [
    cell(rows, {
      x: "offsetLabel",
      y: "cohort",
      key: "rowKey",
      color: (row: MatrixRow) => intensityLevel(row.ratio ?? 0),
    }),
    ...(labels
      ? [
          text(rows, {
            x: "offsetLabel",
            y: "cohort",
            text: (row: MatrixRow) =>
              counts ? formatValue(row.value, "count") : formatValue(row.ratio, "ratio"),
            anchor: "middle",
            fill: "currentColor",
            fontSize: 10,
          }),
        ]
      : []),
  ]
}

const matrixScales = {
  x: { scale: () => scaleBand<string>().padding(0.04) },
  y: { scale: () => scaleBand<string>().padding(0.04) },
}

/** Immature offsets are absent from the answer, so they are drawn as nothing rather than zero. */
export function retentionMatrixDefinition(
  result: MetricResult,
  width: number,
  height: number,
  counts = false,
) {
  const matrices = toRetentionMatrix(result)
  const rows = matrices.flatMap((matrix: RetentionMatrix) =>
    matrix.cells.flatMap((one): MatrixRow[] =>
      one.ratio === null
        ? []
        : [
            {
              ...one,
              group: matrix.group,
              rowKey: `${matrix.group}|${one.cohort}|${one.offset}`,
              offsetLabel: `+${one.offset}`,
            },
          ],
    ),
  )
  const offsets = matrices[0]?.offsets.length ?? 1
  const cohorts = matrices[0]?.cohorts.length ?? 1
  const labels =
    width / (offsets + 1) >= CELL_LABEL_MIN_WIDTH &&
    (height - MATRIX_CHROME_HEIGHT) / cohorts >= CELL_LABEL_MIN_HEIGHT
  const tooltip = {
    ...chartTooltip,
    format(point: { datum: unknown }) {
      const row = point.datum as MatrixRow
      return `${row.cohort} ${row.offsetLabel}\n${formatValue(row.value, "count")} · ${formatValue(row.ratio, "ratio")}`
    },
  }
  if (matrices.length > 1) {
    return defineChart({
      marks: [
        facet(rows, {
          by: "group",
          axes: "cell",
          chart: (cells) => ({ marks: matrixMarks(cells, false, counts), scales: matrixScales }),
        }),
      ],
      scales: { x: null, y: null },
      guides: false,
      color: intensityColor,
      tooltip,
    } as never)
  }
  return defineChart({
    marks: matrixMarks(rows, labels, counts),
    scales: matrixScales,
    color: intensityColor,
    tooltip,
  } as never)
}

interface CurveRow {
  point: MetricPoint | null
  rowKey: string
  cohort: string
  offset: number
  ratio: number
}

export function retentionCurvesDefinition(result: MetricResult) {
  const matrices = toRetentionMatrix(result)
  const rows = matrices.flatMap((matrix) =>
    matrix.cells.flatMap((one): CurveRow[] =>
      one.ratio === null
        ? []
        : [
            {
              rowKey: `${matrix.group}|${one.cohort}|${one.offset}`,
              cohort: matrix.group ? `${matrix.group} · ${one.cohort}` : one.cohort,
              offset: one.offset,
              ratio: one.ratio,
              point: one.point,
            },
          ],
    ),
  )
  const offsets = [...new Set(rows.map((row) => row.offset))].toSorted((a, b) => a - b)
  const mean = offsets.map((offset) => {
    const ratios = rows.filter((row) => row.offset === offset).map((row) => row.ratio)
    return { offset, ratio: ratios.reduce((sum, ratio) => sum + ratio, 0) / ratios.length }
  })
  return defineChart({
    marks: [
      lineY(rows, {
        x: "offset",
        y: "ratio",
        z: "cohort",
        key: "rowKey",
        stroke: "currentColor",
        strokeOpacity: 0.2,
      }),
      lineY(mean, {
        id: "mean",
        x: "offset",
        y: "ratio",
        stroke: "var(--chart-1)",
        strokeWidth: 3,
      }),
    ],
    scales: {
      x: { scale: scaleLinear, axis: { label: "Days since first activity" } },
      y: { scale: scaleLinear, nice: true, grid: true, axis: valueTicks("ratio") },
    },
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as CurveRow
        return `${row.cohort ?? "Mean"} +${row.offset}\n${formatValue(row.ratio, "ratio")}`
      },
    },
  } as never)
}

function foldedOf(links: never, folded: boolean): never {
  return (links as readonly { data: { folded: boolean } }[]).filter(
    (one) => one.data.folded === folded,
  ) as never
}

function terminalsOf(nodes: never, terminal: boolean): never {
  return (nodes as readonly { data: { terminal: boolean } }[]).filter(
    (node) => node.data.terminal === terminal,
  ) as never
}

const flowLink = (rows: never, dashed: boolean) =>
  link(rows, {
    x1: "x1",
    y1: "y1",
    x2: "x2",
    y2: "y2",
    key: "key",
    strokeWidth: (flow: { width: number }) => Math.max(1, flow.width),
    strokeOpacity: dashed ? 0.2 : 0.35,
    stroke: dashed ? "currentColor" : "var(--chart-1)",
    lineCap: "butt",
  } as never)

export function flowDefinition(result: MetricResult, backward = false) {
  const { nodes, links } = toFlow(result, { backward })
  return defineChart({
    marks: [
      sankeyDiagram({
        nodes,
        links,
        nodeKey: "id",
        source: "source",
        target: "target",
        value: "value",
        align: "left",
        nodeWidth: 12,
        nodePadding: ({ height }: { height: number }) => Math.max(8, height * 0.03),
        inset: 12,
        marks: ({ nodes: layoutNodes, links: layoutLinks }: { nodes: never; links: never }) =>
          [
            flowLink(foldedOf(layoutLinks, false), false),
            flowLink(foldedOf(layoutLinks, true), true),
            rect(terminalsOf(layoutNodes, false), {
              x1: "x0",
              x2: "x1",
              y1: "y0",
              y2: "y1",
              key: "key",
              inset: 0,
              fill: "var(--chart-1)",
            } as never),
            rect(terminalsOf(layoutNodes, true), {
              x1: "x0",
              x2: "x1",
              y1: "y0",
              y2: "y1",
              key: "key",
              inset: 0,
              fill: "var(--muted-foreground)",
            } as never),
            text(layoutNodes, {
              x: "x",
              y: "y",
              text: (node: { data: { name: string } }) => node.data.name,
              key: "key",
              fill: "currentColor",
              fontSize: 10,
              dx: 8,
              anchor: "start",
            } as never),
          ] as const,
      } as never),
    ],
    scales: { x: null, y: null },
    guides: false,
    focus: "nearest",
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const flow = point.datum as {
          data?: { folded?: boolean; point?: MetricPoint; name?: string }
        }
        const data = flow.data
        if (data?.name) {
          return data.name === "(end)" ? "(end): no further event" : data.name
        }
        if (data?.folded)
          return `other transitions (combined): ${formatValue(data.point?.value ?? 0, "count")} users`
        const keys = data?.point?.group
        return `${keys?.from} → ${keys?.to}: ${formatValue(data?.point?.value ?? 0, "count")} users`
      },
    },
  } as never)
}

interface ConversionRow {
  rowKey: string
  variant: string
  measure: string
  value: number
  rate: number
}

export function conversionDefinition(
  rows: readonly VariantConversion[],
  context: DefinitionContext,
) {
  const flat = rows.flatMap((row): ConversionRow[] =>
    (["exposed", "converted"] as const).map((measure) => ({
      rowKey: `${row.variant}|${measure}`,
      variant: row.variant,
      measure,
      value: row[measure],
      rate: row.rate,
    })),
  )
  return defineChart({
    marks: [
      barY(flat, {
        x: "variant",
        y: "value",
        color: "measure",
        key: "rowKey",
        layout: group(),
      }),
      ruleY([0]),
      text(
        flat.filter((row) => row.measure === "exposed"),
        {
          x: "variant",
          y: "value",
          text: (row: ConversionRow) => `${formatValue(row.rate, "ratio")} converted`,
          dy: -6,
          anchor: "middle",
          fill: "currentColor",
        },
      ),
    ],
    scales: {
      x: { scale: () => scaleBand<string>().padding(0.3) },
      y: { scale: scaleLinear, nice: true, grid: true, axis: valueTicks("count") },
    },
    color: seriesColorScale(["exposed", "converted"], context.hidden, context.setHidden),
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as ConversionRow
        return `${row.variant} ${row.measure}\n${formatValue(row.value, "count")}`
      },
    },
  } as never)
}

export function diagnosticsDefinition(
  rows: readonly VariantDiagnostic[],
  context: DefinitionContext,
) {
  const variants = [...new Set(rows.map((row) => row.variant))]
  return defineChart({
    marks: [
      barY(rows, {
        x: "bucket",
        y: "assigned",
        color: "variant",
        key: "rowKey",
        layout: group(),
      }),
      ruleY([0]),
    ],
    scales: {
      x: { scale: () => scaleBand<string>().padding(0.2) },
      y: { scale: scaleLinear, nice: true, grid: true, axis: valueTicks("count") },
    },
    color: seriesColorScale(variants, context.hidden, context.setHidden),
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as VariantDiagnostic
        return `${row.bucket} ${row.variant}\n${formatValue(row.assigned, "count")} assigned`
      },
    },
  } as never)
}

/** An experiment answer takes the form of what it holds: a funnel, counts, or series over time. */
function variantsDefinition(context: DrawContext) {
  const { result } = context
  const shape = toVariantSeries(result)
  if (shape.shape === "funnel") return funnelDefinition(result, context)
  if (shape.shape === "conversion") return conversionDefinition(shape.rows, context)
  if (shape.shape === "diagnostics") return diagnosticsDefinition(shape.rows, context)
  const series = toSeries(result, { topN: null })
  return temporalDefinition("line", {
    ...context,
    series,
    rows: rowsOf(series),
    facetBy: undefined,
  })
}

export const analysisKinds: ChartKindDefinition[] = [
  {
    id: "funnel",
    label: "Funnel",
    family: "behaviour",
    order: { funnel: 10 },
    draw: (context) => funnelDefinition(context.result, context),
  },
  {
    id: "retention-matrix",
    label: "Matrix",
    family: "behaviour",
    order: { retention: 10 },
    height: retentionMatrixHeight,
    description: "Offsets not yet observable are blank.",
    draw: ({ result, width, height, options }) =>
      retentionMatrixDefinition(result, width, height, options.retentionValues === "count"),
  },
  {
    id: "retention-curves",
    label: "Curves",
    family: "behaviour",
    order: { retention: 20 },
    draw: ({ result }) => retentionCurvesDefinition(result),
  },
  {
    id: "flow",
    label: "Flow",
    family: "behaviour",
    order: { paths: 10 },
    select: false,
    draw: ({ result, options }) => flowDefinition(result, options.flowBackward === true),
  },
  {
    id: "variants",
    label: "Variants",
    family: "compare",
    order: { variants: 10 },
    draw: variantsDefinition,
  },
]
