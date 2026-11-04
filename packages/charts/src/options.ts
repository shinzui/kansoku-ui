import type { MetricResult } from "@kansoku-ui/api"

import type { ValueKind } from "./format"

export interface ChartOptions {
  /** Keep the top N series, folding the rest; null disables folding. Default 12. */
  topN?: number | null
  otherLabel?: string
  hiddenSeries?: string[]
  /** Small multiples per value of the first grouping dimension. */
  facet?: boolean
  referenceLines?: { value: number; label?: string }[]
  dataLabels?: boolean
  points?: boolean
  valueKind?: ValueKind
  /** Absent buckets: a gap, or a zero. Stacked and normalized kinds always use zero. */
  fillMissing?: "gap" | "zero"
  statAggregate?: "sum" | "last" | "average"
  /** A second answer drawn dashed over the first, aligned by bucket position. */
  comparison?: { result: MetricResult; label: string }
  ariaLabel?: string
  ariaDescription?: string
}
