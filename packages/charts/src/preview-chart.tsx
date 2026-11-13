import type { MetricResult } from "@kansoku-ui/api"
import { areaY, barY, defineChart, lineY } from "@tanstack/charts"
import { Chart } from "@tanstack/charts/react"
import { scaleBand } from "@tanstack/charts/scales/band"
import { scaleLinear } from "@tanstack/charts/scales/linear"
import { scaleUtc } from "d3-scale"
import { useMemo } from "react"

import { toFunnelSteps } from "./transform/funnel"
import { pooledCurve, toRetentionMatrix } from "./transform/retention"
import { toSeries } from "./transform/series"

/**
 * The form a library card's preview takes: a trend's line, a funnel's steps, or a retention curve.
 */
export type PreviewForm = "spark" | "steps" | "curve"

export const PREVIEW_HEIGHT = 56

interface Row {
  key: string
  x: Date | number | string
  y: number
}

/** The first series over time, without the whole-range point. */
function sparkRows(result: MetricResult): Row[] {
  const [series] = toSeries(result, { topN: null })
  return (series?.points ?? [])
    .filter((point) => point.date !== null && point.value !== null)
    .map((point) => ({ key: point.bucket ?? "", x: point.date as Date, y: point.value ?? 0 }))
}

/** One bar per step of the first funnel (the ungrouped one, or the first group). */
function stepRows(result: MetricResult): Row[] {
  const [funnel] = toFunnelSteps(result)
  return (funnel?.steps ?? [])
    .filter((step) => step.reached !== null)
    .map((step) => ({ key: String(step.index), x: `${step.index}`, y: step.reached ?? 0 }))
}

/** The share retained at each offset, weighted across every cohort and segment; offset 0 is 1. */
function curveRows(result: MetricResult): Row[] {
  return pooledCurve(toRetentionMatrix(result)).map((point) => ({
    key: String(point.offset),
    x: point.offset,
    y: point.ratio,
  }))
}

export function previewRows(result: MetricResult, preview: PreviewForm): Row[] {
  if (preview === "steps") return stepRows(result)
  if (preview === "curve") return curveRows(result)
  return sparkRows(result)
}

function definitionOf(rows: Row[], preview: PreviewForm) {
  if (preview === "steps") {
    return defineChart({
      marks: [barY(rows, { x: "x", y: "y", key: "key", fillOpacity: 0.85 })],
      scales: {
        x: { scale: () => scaleBand<string>().padding(0.15) },
        y: { scale: scaleLinear },
      },
      guides: false,
      keyboard: false,
    } as never)
  }
  const x = preview === "curve" ? { scale: scaleLinear } : { scale: scaleUtc }
  return defineChart({
    marks: [
      areaY(rows, { x: "x", y1: () => 0, y2: "y", key: "key", fillOpacity: 0.15 }),
      lineY(rows, { x: "x", y: "y", key: "key" }),
    ],
    scales: { x, y: { scale: scaleLinear } },
    guides: false,
    keyboard: false,
  } as never)
}

/**
 * A card-sized chart without axes, guides, legend or keyboard focus, drawn with the theme palette
 * like every other chart (ADR-3). It draws nothing when there is too little to draw.
 */
export function PreviewChart({
  result,
  preview,
  ariaLabel,
  height = PREVIEW_HEIGHT,
}: {
  result: MetricResult
  preview: PreviewForm
  ariaLabel: string
  height?: number
}) {
  const definition = useMemo(() => {
    const rows = previewRows(result, preview)
    if (rows.length < (preview === "steps" ? 1 : 2)) return null
    return definitionOf(rows, preview)
  }, [result, preview])
  if (!definition) return null
  return (
    <div className="ks-chart" data-testid="preview-chart" data-preview={preview}>
      <Chart
        definition={definition as never}
        ariaLabel={ariaLabel}
        height={height}
        initialWidth={240}
      />
    </div>
  )
}
