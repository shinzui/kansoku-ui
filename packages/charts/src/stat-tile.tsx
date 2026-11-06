import type { MetricResult, TimeGrain } from "@kansoku-ui/api"
import { Card, CardContent } from "@kansoku-ui/ui/components/card"
import { defineChart, lineY } from "@tanstack/charts"
import { Chart } from "@tanstack/charts/react"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { scaleUtc } from "d3-scale"
import { type ReactNode, useMemo } from "react"

import { formatValue, type ValueKind } from "./format"
import type { ChartOptions } from "./options"
import { toSeries } from "./transform/series"

function aggregate(values: readonly number[], how: "sum" | "last" | "average"): number | null {
  if (values.length === 0) return null
  if (how === "last") return values.at(-1) ?? null
  const sum = values.reduce((total, value) => total + value, 0)
  return how === "sum" ? sum : sum / values.length
}

export function headlineOf(
  result: MetricResult,
  options: Pick<ChartOptions, "statAggregate" | "valueKind">,
): number | null {
  const how = options.statAggregate ?? (options.valueKind === "ratio" ? "last" : "sum")
  const values = result.points.map((point) => point.value)
  return aggregate(values, how)
}

function deltaText(current: number | null, previous: number | null): string | null {
  if (current === null || previous === null) return null
  if (previous === 0) return "no prior data"
  const change = (current - previous) / Math.abs(previous)
  return `${change >= 0 ? "+" : "−"}${Math.abs(change * 100).toFixed(1)}%`
}

/**
 * A headline number, the delta against a comparison, and a sparkline without guides. `caption` is
 * a line under the number that says what it is of, for example "of visitors".
 */
export function StatTile({
  result,
  options,
  title,
  caption,
}: {
  result: MetricResult
  options: ChartOptions
  grain?: TimeGrain | undefined
  title?: ReactNode
  caption?: ReactNode
}) {
  const valueKind: ValueKind = options.valueKind ?? "count"
  const headline = options.statHeadline ? options.statHeadline.current : headlineOf(result, options)
  const previous = options.statHeadline
    ? options.statHeadline.previous
    : options.comparison
      ? headlineOf(options.comparison.result, options)
      : null
  const delta = deltaText(headline, previous)
  const definition = useMemo(() => {
    const [series] = toSeries(result, { topN: null })
    const rows = (series?.points ?? []).filter((point) => point.date !== null)
    if (rows.length < 2) return null
    return defineChart({
      marks: [lineY(rows, { x: "date", y: "value", key: (point) => point.bucket ?? "" })],
      scales: { x: { scale: scaleUtc }, y: { scale: scaleLinear } },
      guides: false,
      keyboard: false,
    } as never)
  }, [result])
  return (
    <Card size="sm" data-testid="stat-tile" className="ks-chart">
      <CardContent className="flex flex-col gap-1">
        {title ? <span className="text-xs text-muted-foreground">{title}</span> : null}
        <span className="text-2xl font-semibold" data-testid="stat-value">
          {formatValue(headline, valueKind)}
        </span>
        {caption ? (
          <span className="text-xs text-muted-foreground" data-testid="stat-caption">
            {caption}
          </span>
        ) : null}
        {delta ? (
          <span className="text-xs text-muted-foreground" data-testid="stat-delta">
            {delta === "no prior data" ? delta : `${delta} vs ${options.comparison?.label}`}
          </span>
        ) : null}
        {definition ? (
          <Chart
            definition={definition as never}
            ariaLabel={options.ariaLabel ?? `${result.metric} trend`}
            height={48}
            initialWidth={240}
          />
        ) : null}
      </CardContent>
    </Card>
  )
}
