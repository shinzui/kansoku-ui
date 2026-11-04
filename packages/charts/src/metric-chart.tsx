import type { MetricPoint, MetricResult, TimeGrain } from "@kansoku-ui/api"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { defineChart } from "@tanstack/charts"
import { brushX } from "@tanstack/charts/interaction/brush"
import { controlledSignal } from "@tanstack/charts/interaction/signal"
import { Chart } from "@tanstack/charts/react"
import { keyedSelection } from "@tanstack/charts/selection"
import { useCallback, useMemo, useState } from "react"

import {
  conversionDefinition,
  diagnosticsDefinition,
  flowDefinition,
  funnelDefinition,
  retentionCurvesDefinition,
  retentionMatrixDefinition,
  retentionMatrixHeight,
} from "./definitions/analysis"
import {
  barDefinition,
  DONUT_WARNING_SLICES,
  donutDefinition,
  heatmapDefinition,
} from "./definitions/categorical"
import { rowsOf, type SeriesRow } from "./definitions/shared"
import { TEMPORAL_KINDS, temporalDefinition, type TemporalKind } from "./definitions/temporal"
import { bucketEnd, formatBucket, parseBucket, type ValueKind } from "./format"
import { type ChartKind, dimensionsOf, groupKeysOf } from "./kinds"
import type { ChartOptions } from "./options"
import { ResultTable } from "./result-table"
import { StatTile } from "./stat-tile"
import { EmptyState } from "./states"
import { type Series, seriesKeyOf, toSeries } from "./transform/series"
import { toVariantSeries } from "./transform/variants"

export interface SelectedPoint {
  bucket: string | null
  group: Record<string, string | null>
  value: number
  seriesKey: string
}

export interface MetricChartProps {
  result: MetricResult
  kind: ChartKind
  options?: ChartOptions
  grain?: TimeGrain
  onBrush?: (range: { from: Date; to: Date }) => void
  onPointSelect?: (point: SelectedPoint) => void
  /** Persist what the legend hides; `options.hiddenSeries` seeds it. */
  onHiddenSeriesChange?: (hidden: string[]) => void
  height?: number
}

const NO_OPTIONS: ChartOptions = {}
const DEFAULT_HEIGHT = 320
const INITIAL_WIDTH = 720

const STACKED: ReadonlySet<ChartKind> = new Set([
  "area-stacked",
  "area-normalized",
  "column-stacked",
  "column-normalized",
])

function seriesFor(
  result: MetricResult,
  kind: ChartKind,
  options: ChartOptions,
  grain?: TimeGrain,
) {
  return toSeries(result, {
    ...(grain ? { grain } : {}),
    topN: options.topN === undefined ? 12 : options.topN,
    ...(options.otherLabel ? { otherLabel: options.otherLabel } : {}),
    // A stack cannot hold a gap: zeros are forced, and nothing else invents them.
    fillMissing: STACKED.has(kind) ? "zero" : (options.fillMissing ?? "gap"),
  })
}

function defaultAriaLabel(result: MetricResult): string {
  const dimensions = dimensionsOf(result)
  return dimensions.length > 0 ? `${result.metric} by ${dimensions.join(" and ")}` : result.metric
}

function selectedPointOf(datum: unknown, result: MetricResult): SelectedPoint | null {
  const row = datum as Partial<SeriesRow> & {
    series?: Series
    point?: MetricPoint | null
    data?: { point?: MetricPoint }
  }
  const direct = row.point ?? row.data?.point
  if (direct) {
    return {
      bucket: direct.bucket,
      group: direct.group,
      value: direct.value,
      seriesKey: seriesKeyOf(direct.group, groupKeysOf(result)) || "value",
    }
  }
  if (!row.series) return null
  const point =
    row.pointIndex === undefined ? row.series.points[0] : row.series.points[row.pointIndex]
  // A filled bucket or a folded series has no answer behind it to inspect.
  if (!point?.source) return null
  return {
    bucket: point.bucket,
    group: row.series.group,
    value: point.value ?? 0,
    seriesKey: row.series.key,
  }
}

function isDefined<Value>(value: Value | null | undefined): value is Value {
  return value !== null && value !== undefined
}

interface BrushState {
  /** A brush belongs to the answer it was drawn on; a new answer has its own buckets. */
  result: MetricResult
  start: string
  end: string
}

/**
 * The single chart boundary: screens pass a result and a kind, and never author a definition.
 * Colour follows the series, not the set of visible ones; absent data stays absent.
 */
export function MetricChart({
  result,
  kind,
  options = NO_OPTIONS,
  grain,
  onBrush,
  onPointSelect,
  onHiddenSeriesChange,
  height = DEFAULT_HEIGHT,
}: MetricChartProps) {
  const valueKind: ValueKind = options.valueKind ?? "count"
  const series = useMemo(
    () => seriesFor(result, kind, options, grain),
    // `options` is compared by the fields that shape series.
    // oxlint-disable-next-line react/exhaustive-deps
    [result, kind, grain, options.topN, options.otherLabel, options.fillMissing],
  )
  const [hidden, setHiddenState] = useState<readonly string[]>(options.hiddenSeries ?? [])
  const setHidden = useCallback(
    (next: string[]) => {
      setHiddenState(next)
      onHiddenSeriesChange?.(next)
    },
    [onHiddenSeriesChange],
  )
  const [selected, setSelected] = useState<string | null>(null)
  const [brushed, setBrush] = useState<BrushState | null>(null)
  const brush = brushed?.result === result ? brushed : null
  const buckets = useMemo(
    () =>
      [...new Set(result.points.map((point) => point.bucket).filter(isDefined))].toSorted(
        (left, right) => parseBucket(left).getTime() - parseBucket(right).getTime(),
      ),
    [result],
  )

  const chartHeight = kind === "retention-matrix" ? retentionMatrixHeight(result, height) : height
  const definition = useMemo(() => {
    const comparison = options.comparison
      ? seriesFor(options.comparison.result, kind, options, grain)
      : undefined
    const context = {
      series,
      rows: rowsOf(series),
      bucketLabels: buckets,
      options: { ...options, ...(comparison ? { comparisonSeries: comparison } : {}) },
      facetBy: dimensionsOf(result)[0],
      grain,
      valueKind,
      hidden,
      setHidden,
    }
    let built: unknown
    if (TEMPORAL_KINDS.has(kind)) built = temporalDefinition(kind as TemporalKind, context)
    else if (kind === "heatmap") built = heatmapDefinition(context)
    else if (kind === "bar") built = barDefinition(context)
    else if (kind === "donut") built = donutDefinition(context)
    else if (kind === "funnel") built = funnelDefinition(result, context)
    else if (kind === "retention-matrix")
      built = retentionMatrixDefinition(
        result,
        INITIAL_WIDTH,
        chartHeight,
        options.retentionValues === "count",
      )
    else if (kind === "retention-curves") built = retentionCurvesDefinition(result)
    else if (kind === "flow") built = flowDefinition(result, options.flowBackward === true)
    else if (kind === "variants") {
      const shape = toVariantSeries(result)
      if (shape.shape === "funnel") built = funnelDefinition(result, context)
      else if (shape.shape === "conversion") built = conversionDefinition(shape.rows, context)
      else if (shape.shape === "diagnostics") built = diagnosticsDefinition(shape.rows, context)
      else {
        const variantSeries = toSeries(result, { topN: null })
        built = temporalDefinition("line", {
          ...context,
          series: variantSeries,
          rows: rowsOf(variantSeries),
          facetBy: undefined,
        })
      }
    } else return null

    const extensions: Record<string, unknown> = {}
    if (onBrush && TEMPORAL_KINDS.has(kind) && buckets.length > 1) {
      const band = kind.startsWith("column")
      const candidates = band ? buckets : buckets.map(parseBucket)
      const first = candidates[0]
      const last = candidates.at(-1)
      const toValue = (bucket: string) => (band ? bucket : parseBucket(bucket))
      const textOf = (value: unknown) =>
        value instanceof Date
          ? (buckets.find((bucket) => parseBucket(bucket).getTime() === value.getTime()) ?? "")
          : String(value)
      extensions.controls = [
        brushX({
          ariaLabel: "Time range",
          selectionStyle: { fill: "currentColor", fillOpacity: brush ? 0.06 : 0, stroke: "none" },
          handleStyle: { fill: "currentColor", fillOpacity: brush ? 0.35 : 0, stroke: "none" },
          values: candidates as unknown as readonly never[],
          range: controlledSignal(
            (brush
              ? { start: toValue(brush.start), end: toValue(brush.end) }
              : { start: first, end: last }) as never,
            (next: { start: unknown; end: unknown }, { reason }: { reason: { type: string } }) => {
              const state = { result, start: textOf(next.start), end: textOf(next.end) }
              setBrush(state)
              if (reason.type === "commit") {
                // Snapped to buckets; `to` is the exclusive end of the last one.
                onBrush({
                  from: parseBucket(state.start),
                  to: bucketEnd(parseBucket(state.end), grain),
                })
              }
            },
          ),
          format: (value: unknown) => formatBucket(textOf(value), grain),
        } as never),
      ]
    }
    if (onPointSelect && kind !== "flow") {
      extensions.selection = keyedSelection({
        selected: controlledSignal(selected, (next: string | null) => setSelected(next)),
        key: (datum: unknown) => {
          const row = datum as { rowKey?: string; key?: string }
          return row.rowKey ?? row.key ?? null
        },
      } as never)
    }
    return defineChart(built as never, extensions as never)
    // `options` is compared by the fields that shape a definition.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [
    result,
    kind,
    series,
    buckets,
    grain,
    valueKind,
    hidden,
    setHidden,
    brush,
    selected,
    onBrush,
    onPointSelect,
    options.comparison,
    options.facet,
    options.dataLabels,
    options.points,
    options.referenceLines,
    options.retentionValues,
    options.flowBackward,
    chartHeight,
  ])

  const onSelect = useCallback(
    (point: { datum: unknown } | null) => {
      if (!point || !onPointSelect) return
      const selection = selectedPointOf(point.datum, result)
      if (selection) onPointSelect(selection)
    },
    [onPointSelect, result],
  )

  if (result.points.length === 0) return <EmptyState />
  if (kind === "stat") {
    return <StatTile result={result} options={options} grain={grain} />
  }
  if (kind === "table") {
    return <ResultTable result={result} grain={grain} valueKind={valueKind} />
  }
  if (!definition) return null

  const description =
    options.ariaDescription ??
    (kind === "retention-matrix" ? "Offsets not yet observable are blank." : undefined)
  const showDonutWarning = kind === "donut" && series.length > DONUT_WARNING_SLICES
  return (
    <div className="ks-chart flex flex-col gap-2" data-chart-kind={kind}>
      {showDonutWarning ? (
        <Badge variant="outline" className="self-start" data-testid="donut-warning">
          {series.length} slices are hard to compare; a bar chart may read better
        </Badge>
      ) : null}
      <Chart
        definition={definition as never}
        ariaLabel={options.ariaLabel ?? defaultAriaLabel(result)}
        {...(description ? { ariaDescription: description } : {})}
        height={chartHeight}
        initialWidth={INITIAL_WIDTH}
        {...(onPointSelect ? { onSelect: onSelect as never } : {})}
      />
      {brush ? (
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span data-testid="brush-range">
            {formatBucket(brush.start, grain)} – {formatBucket(brush.end, grain)}
          </span>
          <Button size="xs" variant="ghost" onPress={() => setBrush(null)}>
            Reset
          </Button>
        </div>
      ) : null}
      {options.comparison ? (
        <p className="text-xs text-muted-foreground">Dashed: {options.comparison.label}</p>
      ) : null}
    </div>
  )
}
