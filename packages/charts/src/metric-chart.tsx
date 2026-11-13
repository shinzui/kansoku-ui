import {
  isAdditiveAcrossGroups,
  type MetricPoint,
  type MetricQuery,
  type MetricResult,
  reductionOf,
  type TimeGrain,
} from "@kansoku-ui/api"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { defineChart } from "@tanstack/charts"
import { brushX } from "@tanstack/charts/interaction/brush"
import { controlledSignal } from "@tanstack/charts/interaction/signal"
import { Chart } from "@tanstack/charts/react"
import { keyedSelection } from "@tanstack/charts/selection"
import { createElement, useCallback, useMemo, useState } from "react"

import { overlayCaption } from "./definitions/overlays"
import { type DrawContext, rowsOf, type SeriesRow } from "./definitions/shared"
import { bucketEnd, formatBucket, parseBucket, type ValueKind } from "./format"
import { dimensionsOf, groupKeysOf } from "./group-keys"
import type { ChartKind } from "./kinds"
import type { ChartOptions } from "./options"
import { chartKind, kindRequirements } from "./registry"
import { RetentionHatch } from "./retention-cohorts"
import { EmptyState } from "./states"
import { cumulativeSeries, movingAverage, windowLabel } from "./transform/overlays"
import { DEFAULT_TOP_N, type Series, seriesKeyOf, toSeries } from "./transform/series"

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
  /** The query behind the result, when there is one: kinds read how its metric behaves from it. */
  query?: MetricQuery
  onBrush?: (range: { from: Date; to: Date }) => void
  onPointSelect?: (point: SelectedPoint) => void
  /** Persist what the legend hides; `options.hiddenSeries` seeds it. */
  onHiddenSeriesChange?: (hidden: string[]) => void
  height?: number
}

const NO_OPTIONS: ChartOptions = {}
const DEFAULT_HEIGHT = 320
const INITIAL_WIDTH = 720

function seriesFor(
  result: MetricResult,
  kind: ChartKind,
  options: ChartOptions,
  grain?: TimeGrain,
) {
  return toSeries(result, {
    ...(grain ? { grain } : {}),
    topN:
      options.topN === undefined ? (chartKind(kind).defaultTopN ?? DEFAULT_TOP_N) : options.topN,
    ...(options.otherLabel ? { otherLabel: options.otherLabel } : {}),
    fillMissing: chartKind(kind).fillMissing ?? options.fillMissing ?? "gap",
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

/** The same object until a field changes, so a new option needs no edit to this file's memos. */
function useStableOptions(options: ChartOptions): ChartOptions {
  const [stable, setStable] = useState(options)
  const previous = stable as Record<string, unknown>
  const next = options as Record<string, unknown>
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)])
  if ([...keys].every((key) => previous[key] === next[key])) return stable
  setStable(options)
  return options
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
  options: givenOptions = NO_OPTIONS,
  grain,
  query,
  onBrush,
  onPointSelect,
  onHiddenSeriesChange,
  height = DEFAULT_HEIGHT,
}: MetricChartProps) {
  const options = useStableOptions(givenOptions)
  const kindDefinition = chartKind(kind)
  const valueKind: ValueKind = options.valueKind ?? "count"
  const overlaid = kindDefinition.overlays === true
  const cumulative = overlaid && options.cumulative === true
  const averageSize = overlaid && !cumulative ? options.movingAverage : undefined
  const raw = useMemo(
    () => seriesFor(result, kind, options, grain),
    // `options` is compared by the fields that shape series.
    // oxlint-disable-next-line react/exhaustive-deps
    [result, kind, grain, options.topN, options.otherLabel, options.fillMissing],
  )
  const series = useMemo(() => (cumulative ? cumulativeSeries(raw) : raw), [raw, cumulative])
  const averageRows = useMemo(
    () => (averageSize ? rowsOf(movingAverage(series, averageSize)) : undefined),
    [series, averageSize],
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
  // From the series, which hold the buckets nobody answered for; every series has the same ones.
  const buckets = useMemo(
    () => (raw[0]?.points ?? []).map((point) => point.bucket).filter(isDefined),
    [raw],
  )

  const chartHeight = kindDefinition.height?.(result, height) ?? height
  const comparisonResult = options.comparison?.result
  const drawContext = useMemo((): DrawContext => {
    const previous = options.comparison
      ? seriesFor(options.comparison.result, kind, options, grain)
      : undefined
    const comparison = previous && cumulative ? cumulativeSeries(previous) : previous
    return {
      result,
      query,
      comparison: comparisonResult,
      width: INITIAL_WIDTH,
      height: chartHeight,
      reduction: options.reduction ?? (query ? reductionOf(query) : "sum"),
      additive: query ? isAdditiveAcrossGroups(query) : true,
      series,
      rows: rowsOf(series),
      ...(averageRows ? { averageRows } : {}),
      bucketLabels: buckets,
      options: { ...options, ...(comparison ? { comparisonSeries: comparison } : {}) },
      facetBy: dimensionsOf(result)[0],
      grain,
      valueKind,
      hidden,
      setHidden,
    }
  }, [
    result,
    query,
    kind,
    options,
    comparisonResult,
    chartHeight,
    series,
    averageRows,
    cumulative,
    buckets,
    grain,
    valueKind,
    hidden,
    setHidden,
  ])
  const needsComparison = kindRequirements(kind, {
    result,
    query,
    comparison: comparisonResult,
    canCompare: true,
  }).comparison
  const waiting = needsComparison === true && !options.comparison
  const definition = useMemo(() => {
    if (!kindDefinition.draw || waiting) return null
    const built = kindDefinition.draw(drawContext)

    const extensions: Record<string, unknown> = {}
    if (onBrush && kindDefinition.brush && buckets.length > 1) {
      const band = kindDefinition.brush === "band"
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
    if (onPointSelect && kindDefinition.select !== false) {
      extensions.selection = keyedSelection({
        selected: controlledSignal(selected, (next: string | null) => setSelected(next)),
        key: (datum: unknown) => {
          const row = datum as { rowKey?: string; key?: string }
          return row.rowKey ?? row.key ?? null
        },
      } as never)
    }
    return defineChart(built as never, extensions as never)
  }, [
    result,
    kindDefinition,
    drawContext,
    waiting,
    buckets,
    grain,
    brush,
    selected,
    onBrush,
    onPointSelect,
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
  if (waiting) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="chart-waiting">
        Loading the previous period…
      </p>
    )
  }
  if (kindDefinition.component) {
    return createElement(kindDefinition.component, { result, options, grain, valueKind })
  }
  if (!definition) return null

  const description = options.ariaDescription ?? kindDefinition.description
  const notice = kindDefinition.notice?.(drawContext)
  const derivedCaption = overlayCaption(
    { cumulative, movingAverage: averageSize },
    averageSize ? windowLabel(averageSize, grain) : null,
    grain ?? "day",
  )
  return (
    <div className="ks-chart relative flex flex-col gap-2" data-chart-kind={kind}>
      {kind === "retention-matrix" ? <RetentionHatch /> : null}
      {notice ? (
        <Badge variant="outline" className="self-start" data-testid={`${kind}-warning`}>
          {notice}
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
      {derivedCaption ? (
        <p className="text-xs text-muted-foreground" data-testid="overlay-caption">
          {derivedCaption}
        </p>
      ) : null}
      {options.comparison && kindDefinition.dashedComparison ? (
        <p className="text-xs text-muted-foreground">Dashed: {options.comparison.label}</p>
      ) : null}
    </div>
  )
}
