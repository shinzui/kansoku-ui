import type { MetricPoint, MetricResult } from "@kansoku-ui/api"
import {
  areaY,
  barY,
  cell,
  defineChart,
  dot,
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
import { scaleUtc } from "d3-scale"

import { formatValue } from "../format"
import { seriesColorScale } from "../interactions"
import type { ChartKindDefinition } from "../registry"
import { toFlow } from "../transform/flow"
import { type FunnelSeries, toFunnelSteps } from "../transform/funnel"
import {
  ALL_COHORTS_LABEL,
  cohortLabel,
  offsetLabel,
  pooledCurve,
  type RetentionPeriodName,
  type RetentionCell,
  type RetentionMatrix,
  type RetentionTrendRow,
  toRetentionMatrix,
  toRetentionTrend,
  weightedCurve,
} from "../transform/retention"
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

const SUMMARY_GAP = "\u2007"

/** Tall enough that every cohort's row, the summary, and the gap below it can carry text. */
export function retentionMatrixHeight(result: MetricResult, minimum: number): number {
  const cohorts = new Set(result.points.map((point) => point.group.cohort)).size
  return Math.max(minimum, MATRIX_CHROME_HEIGHT + (cohorts + 2) * MATRIX_ROW_HEIGHT)
}

interface MatrixRow extends RetentionCell {
  rowKey: string
  group: string
  /** The column: "People" for the size, else the offset's period label (`W0`, `W1`). */
  column: string
  size: number | null
  /** The cohort exists but this offset has not wholly happened yet: drawn hatched. */
  immature: boolean
}

/** The size column's header, a count of people, kept apart from the period columns. */
export const PEOPLE_COLUMN = "People"

/**
 * The paint of a cell not yet observable: a diagonal hatch defined once per page
 * (`RetentionHatch`), so it is visible but quiet in both themes.
 */
export const HATCH_FILL = "url(#ks-retention-hatch)"

/** The People column is a count with a neutral fill; period 0 is the whole cohort, 100%. */
function matrixMarks(rows: readonly MatrixRow[], labels: boolean, counts: boolean) {
  const observed = rows.filter((row) => !row.immature)
  const immature = rows.filter((row) => row.immature)
  const isPeople = (row: MatrixRow) => row.column === PEOPLE_COLUMN
  return [
    cell(observed, {
      x: "column",
      y: "cohort",
      key: "rowKey",
      color: (row: MatrixRow) => intensityLevel(isPeople(row) ? 0 : (row.ratio ?? 0)),
    }),
    ...(immature.length > 0
      ? [cell(immature, { x: "column", y: "cohort", key: "rowKey", fill: HATCH_FILL })]
      : []),
    ...(labels
      ? [
          text(observed, {
            x: "column",
            y: "cohort",
            text: (row: MatrixRow) =>
              counts || isPeople(row)
                ? formatValue(row.value, "count")
                : formatValue(row.ratio, "ratio"),
            anchor: "middle",
            fill: "currentColor",
            fontSize: 10,
          }),
        ]
      : []),
  ]
}

/** Instances, because a factory's domain is inferred from the rows, in first-seen order. */
function matrixScales(
  matrix: Pick<RetentionMatrix, "offsets" | "cohorts">,
  period: RetentionPeriodName,
) {
  return {
    x: {
      scale: scaleBand<string>()
        .domain([PEOPLE_COLUMN, ...matrix.offsets.map((offset) => offsetLabel(offset, period))])
        .padding(0.04),
    },
    y: {
      // An empty band under the summary sets it apart from the cohorts.
      scale: scaleBand<string>()
        .domain([ALL_COHORTS_LABEL, SUMMARY_GAP, ...matrix.cohorts])
        .padding(0.04),
      axis: {
        ticks: {
          values: [ALL_COHORTS_LABEL, ...matrix.cohorts],
          format: (value: unknown) =>
            value === ALL_COHORTS_LABEL ? ALL_COHORTS_LABEL : cohortLabel(String(value), period),
        },
      },
    },
  }
}

function matrixRowsOf(matrix: RetentionMatrix, period: RetentionPeriodName): MatrixRow[] {
  const rowOf = (one: RetentionCell, size: number | null, column: string): MatrixRow => ({
    ...one,
    group: matrix.group,
    rowKey: `${matrix.group}|${one.cohort}|${column}`,
    column,
    size,
    immature: false,
  })
  const people = (cohort: string, size: number): MatrixRow =>
    rowOf({ cohort, offset: 0, value: size, ratio: 1, point: null }, size, PEOPLE_COLUMN)
  const totalSize = matrix.summary.find((one) => one.offset === 0)?.size ?? 0
  return [
    ...(matrix.summary.length > 0 ? [people(ALL_COHORTS_LABEL, totalSize)] : []),
    ...matrix.summary.map((one) => rowOf(one, one.size, offsetLabel(one.offset, period))),
    ...matrix.cells.flatMap((one) => {
      const size = matrix.sizes[one.cohort] ?? null
      const column = offsetLabel(one.offset, period)
      if (one.offset === 0) return [people(one.cohort, one.value ?? 0), rowOf(one, size, column)]
      if (one.ratio === null) return [{ ...rowOf(one, size, column), immature: true }]
      return [rowOf(one, size, column)]
    }),
  ]
}

/** Immature offsets are absent from the answer: they are hatched, never drawn as zero. */
export function retentionMatrixDefinition(
  result: MetricResult,
  width: number,
  height: number,
  counts = false,
  period: RetentionPeriodName = "day",
) {
  const matrices = toRetentionMatrix(result)
  const rows = matrices.flatMap((matrix) => matrixRowsOf(matrix, period))
  const offsets = (matrices[0]?.offsets.length ?? 1) + 1
  const cohorts = matrices[0]?.cohorts.length ?? 1
  const labels =
    width / (offsets + 1) >= CELL_LABEL_MIN_WIDTH &&
    (height - MATRIX_CHROME_HEIGHT) / (cohorts + 2) >= CELL_LABEL_MIN_HEIGHT
  const tooltip = {
    ...chartTooltip,
    format(point: { datum: unknown }) {
      const row = point.datum as MatrixRow
      const name =
        row.cohort === ALL_COHORTS_LABEL ? ALL_COHORTS_LABEL : cohortLabel(row.cohort, period)
      if (row.immature) return `${name} ${row.column}\nNot yet observable`
      if (row.column === PEOPLE_COLUMN) return `${name}\nPeople: ${formatValue(row.value, "count")}`
      return `${name} ${row.column}: ${formatValue(row.value, "count")} of ${formatValue(row.size, "count")} · ${formatValue(row.ratio, "ratio")}`
    },
  }
  if (matrices.length > 1) {
    const byGroup = new Map(matrices.map((matrix) => [matrix.group, matrix]))
    return defineChart({
      marks: [
        facet(rows, {
          by: "group",
          axes: "cell",
          chart: (cells: readonly MatrixRow[]) => {
            const matrix = byGroup.get(cells[0]?.group ?? "")
            return {
              marks: matrixMarks(cells, false, counts),
              // A facet's chart does not inherit this; without it, levels become hues.
              color: intensityColor,
              ...(matrix ? { scales: matrixScales(matrix, period) } : {}),
            }
          },
        } as never),
      ],
      scales: { x: null, y: null },
      guides: false,
      color: intensityColor,
      tooltip,
    } as never)
  }
  const [only] = matrices
  return defineChart({
    marks: matrixMarks(rows, labels, counts),
    scales: only ? matrixScales(only, period) : {},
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

interface SegmentRow {
  rowKey: string
  segment: string
  offset: number
  value: number
  size: number
  ratio: number
  point: null
}

const PERIOD_UNITS: Record<RetentionPeriodName, string> = {
  day: "Days",
  week: "Weeks",
  month: "Months",
}

/** Offsets on a linear scale, labelled `W0`, `W1`, … at whole periods. */
function curveXAxis(period: RetentionPeriodName) {
  return {
    scale: scaleLinear,
    axis: {
      label: `${PERIOD_UNITS[period]} since first activity`,
      ticks: {
        format: (value: unknown) =>
          Number.isInteger(Number(value)) ? offsetLabel(Number(value), period) : "",
      },
    },
  }
}
const RATIO_Y_AXIS = { scale: scaleLinear, nice: true, grid: true, axis: valueTicks("ratio") }
const WEIGHTED_LABEL = "All cohorts (weighted)"

/** One weighted curve per segment, which the legend toggles. */
function segmentCurvesDefinition(matrices: readonly RetentionMatrix[], context: DrawContext) {
  const period = context.options.retentionPeriod ?? "day"
  const labels = matrices.map((matrix) => matrix.group)
  const rows = matrices.flatMap((matrix) =>
    weightedCurve(matrix).map((point): SegmentRow => ({
      ...point,
      rowKey: `${matrix.group}|${point.offset}`,
      segment: matrix.group,
      point: null,
    })),
  )
  // `color` alone splits the series: a separate `z` would make the legend's toggles paint-only.
  return defineChart({
    marks: [
      lineY(rows, { x: "offset", y: "ratio", key: "rowKey", color: "segment" }),
      dot(rows, { x: "offset", y: "ratio", key: "rowKey", r: 2.5, color: "segment" }),
    ],
    scales: { x: curveXAxis(period), y: RATIO_Y_AXIS },
    color: seriesColorScale(labels, context.hidden, context.setHidden),
    focus: "group-x",
    maxFocusDistance: Number.POSITIVE_INFINITY,
    tooltip: {
      ...chartTooltip,
      formatGroup(points: readonly { datum: unknown }[]) {
        const segments = points.map((point) => point.datum as SegmentRow)
        return [
          offsetLabel(segments[0]?.offset ?? 0, period),
          ...segments.map((row) => `${row.segment}: ${formatValue(row.ratio, "ratio")}`),
        ].join("\n")
      },
      format(point: { datum: unknown }) {
        const row = point.datum as SegmentRow
        return `${row.segment} ${offsetLabel(row.offset, period)}\n${formatValue(row.ratio, "ratio")}`
      },
    },
  } as never)
}

/** A grey line per cohort day, and the weighted line through them all. */
function cohortCurvesDefinition(matrices: readonly RetentionMatrix[], period: RetentionPeriodName) {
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
  const weighted = pooledCurve(matrices).map((point) => ({
    offset: point.offset,
    ratio: point.ratio,
    cohort: WEIGHTED_LABEL,
  }))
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
      lineY(weighted, {
        id: "weighted",
        x: "offset",
        y: "ratio",
        stroke: "var(--chart-1)",
        strokeWidth: 3,
      }),
    ],
    scales: { x: curveXAxis(period), y: RATIO_Y_AXIS },
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as CurveRow
        return `${row.cohort} ${offsetLabel(row.offset, period)}\n${formatValue(row.ratio, "ratio")}`
      },
    },
  } as never)
}

export function retentionCurvesDefinition(context: DrawContext) {
  const matrices = toRetentionMatrix(context.result)
  const segmented = matrices.length > 1 || (matrices[0]?.group ?? "") !== ""
  const mode = context.options.retentionCurves ?? (segmented ? "segments" : "cohorts")
  return mode === "segments" && segmented
    ? segmentCurvesDefinition(matrices, context)
    : cohortCurvesDefinition(matrices, context.options.retentionPeriod ?? "day")
}

/**
 * The weighted average curve alone, from period 0 (everyone, 100%) to the latest offset any
 * cohort reached, as an area under a line: the top half of the cohort analysis.
 */
export function retentionAverageDefinition(result: MetricResult, period: RetentionPeriodName) {
  const rows = pooledCurve(toRetentionMatrix(result)).map((point) => ({
    ...point,
    rowKey: String(point.offset),
    label: offsetLabel(point.offset, period),
  }))
  return defineChart({
    marks: [
      areaY(rows, { x: "offset", y1: () => 0, y2: "ratio", key: "rowKey", fillOpacity: 0.15 }),
      lineY(rows, { x: "offset", y: "ratio", key: "rowKey", strokeWidth: 2 }),
      dot(rows, { x: "offset", y: "ratio", key: "rowKey", r: 3 }),
    ],
    scales: { x: curveXAxis(period), y: { ...RATIO_Y_AXIS, domain: [0, 1] } },
    tooltip: {
      ...chartTooltip,
      format(point: { datum: unknown }) {
        const row = point.datum as (typeof rows)[number]
        return `${row.label}: ${formatValue(row.ratio, "ratio")}\n${formatValue(row.value, "count")} of ${formatValue(row.size, "count")} people`
      },
    },
  } as never)
}

/** Day-N retention over cohort days: a rising line is the answer to "is it improving?". */
export function retentionTrendDefinition(context: DrawContext) {
  const rows = toRetentionTrend(context.result, {
    offset: context.options.retentionTrendOffset,
    period: context.options.retentionPeriod,
  })
  const labels = [...new Set(rows.map((row) => row.series))]
  const multi = labels.length > 1
  const colored = multi ? { color: "series" as const } : {}
  return defineChart({
    marks: [
      lineY(rows, { x: "date", y: "ratio", key: "rowKey", ...colored }),
      dot(
        rows.filter((row) => row.ratio !== null),
        { x: "date", y: "ratio", key: "rowKey", r: 2, ...colored },
      ),
    ],
    scales: { x: { scale: scaleUtc }, y: RATIO_Y_AXIS },
    ...(multi ? { color: seriesColorScale(labels, context.hidden, context.setHidden) } : {}),
    focus: "group-x",
    maxFocusDistance: Number.POSITIVE_INFINITY,
    tooltip: {
      ...chartTooltip,
      formatGroup(points: readonly { datum: unknown }[]) {
        const present = points.map((point) => point.datum as RetentionTrendRow)
        return [
          cohortLabel(present[0]?.cohort ?? "", context.options.retentionPeriod ?? "day"),
          ...present.map((row) => `${row.series}: ${formatValue(row.ratio, "ratio")}`),
        ].join("\n")
      },
      format(point: { datum: unknown }) {
        const row = point.datum as RetentionTrendRow
        return `${cohortLabel(row.cohort, context.options.retentionPeriod ?? "day")}\n${row.series}: ${formatValue(row.ratio, "ratio")}`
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
    description: "Hatched cells are not yet observable.",
    draw: ({ result, width, height, options }) =>
      retentionMatrixDefinition(
        result,
        width,
        height,
        options.retentionValues === "count",
        options.retentionPeriod ?? "day",
      ),
  },
  {
    id: "retention-curves",
    label: "Curves",
    family: "behaviour",
    order: { retention: 20 },
    draw: retentionCurvesDefinition,
  },
  {
    id: "retention-trend",
    label: "Trend",
    family: "behaviour",
    order: { retention: 30 },
    // A trend needs somewhere to go.
    when: ({ result }) => new Set(result.points.map((point) => point.group.cohort)).size >= 2,
    draw: retentionTrendDefinition,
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
