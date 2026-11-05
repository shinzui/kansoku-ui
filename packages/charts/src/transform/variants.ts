import type { MetricPoint, MetricResult } from "@kansoku-ui/api"

import { groupValueLabel } from "../format"

export interface VariantConversion {
  variant: string
  exposed: number
  converted: number
  rate: number
}

/** A first-observed assignment count: a bucket's `assigned_users` for one variant. */
export interface VariantDiagnostic {
  rowKey: string
  bucket: string
  variant: string
  assigned: number
  point: MetricPoint
}

export type VariantShape =
  | { shape: "exposures"; variants: string[] }
  | { shape: "conversion"; rows: VariantConversion[] }
  | { shape: "funnel" }
  | { shape: "diagnostics"; rows: VariantDiagnostic[] }

function variantOf(group: Record<string, string | null>): string {
  return groupValueLabel(group.variant ?? null)
}

/** The distinct variants, plus what kind of experiment answer this is. */
export function toVariantSeries(result: MetricResult): VariantShape {
  if (result.metric === "experiment_funnel") return { shape: "funnel" }
  if (result.metric === "experiment_diagnostics") {
    return {
      shape: "diagnostics",
      rows: result.points.flatMap((point) => {
        if (point.group.measure !== "assigned_users") return []
        const bucket = point.bucket ?? "All time"
        const variant = variantOf(point.group)
        return [{ rowKey: `${bucket}|${variant}`, bucket, variant, assigned: point.value, point }]
      }),
    }
  }
  const hasMeasures = result.points.some((point) => point.group.measure === "exposed")
  if (!hasMeasures) {
    return {
      shape: "exposures",
      variants: [...new Set(result.points.map((point) => variantOf(point.group)))],
    }
  }
  const rows = new Map<string, VariantConversion>()
  for (const { group, value } of result.points) {
    const variant = variantOf(group)
    const row = rows.get(variant) ?? { variant, exposed: 0, converted: 0, rate: 0 }
    if (group.measure === "exposed") row.exposed = value
    else if (group.measure === "converted") row.converted = value
    else if (group.measure === "conversion_rate") row.rate = value
    rows.set(variant, row)
  }
  return { shape: "conversion", rows: [...rows.values()] }
}
