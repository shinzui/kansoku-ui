import type { MetricResult } from "@kansoku-ui/api"

import { groupValueLabel } from "../format"

export interface VariantConversion {
  variant: string
  exposed: number
  converted: number
  rate: number
}

export type VariantShape =
  | { shape: "exposures"; variants: string[] }
  | { shape: "conversion"; rows: VariantConversion[] }
  | { shape: "funnel" }

function variantOf(group: Record<string, string | null>): string {
  return groupValueLabel(group.variant ?? null)
}

/** The distinct variants, plus what kind of experiment answer this is. */
export function toVariantSeries(result: MetricResult): VariantShape {
  if (result.metric === "experiment_funnel") return { shape: "funnel" }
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
    else if (group.measure === "rate") row.rate = value
    rows.set(variant, row)
  }
  return { shape: "conversion", rows: [...rows.values()] }
}
