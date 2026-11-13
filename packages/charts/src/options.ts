import type { MetricResult, Reduction } from "@kansoku-ui/api"

import type { ValueKind } from "./format"

export type ChartBand =
  | { axis: "y"; from: number; to: number; label?: string }
  /** `YYYY-MM-DD`, half-open. */
  | { axis: "x"; from: string; to: string; label?: string }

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
  /**
   * A stat tile's headline and the comparison's, computed by the caller (an exact rate over a
   * range, a ratio of two answers). The tile still draws `result` as its sparkline.
   */
  statHeadline?: { current: number | null; previous: number | null }
  /** A second answer drawn dashed over the first, aligned by bucket position. */
  comparison?: { result: MetricResult; label: string }
  /** What a retention matrix prints in its cells. Default "percent". */
  retentionValues?: "percent" | "count"
  /** What a retention curve is drawn per. Default: segments when the answer has them. */
  retentionCurves?: "cohorts" | "segments"
  /** Which day-N a grouped retention trend shows. Default: the smallest non-zero offset. */
  retentionTrendOffset?: number
  /** The retention query's cohort period, which names offsets (`W3`) and cohorts. Default day. */
  retentionPeriod?: "day" | "week" | "month"
  /** A paths answer anchored on `end`: step 1 walks backward, and time still reads left to right. */
  flowBackward?: boolean
  /** What a kind needs to know per part of a composed answer, by part label. */
  partMeta?: Record<string, { valueKind?: ValueKind; reduction?: Reduction; axisLabel?: string }>
  /** A trailing mean over this many buckets, drawn over each series. */
  movingAverage?: number
  /** Turns each series into its running total. Wins over `movingAverage`. */
  cumulative?: boolean
  /** Shaded value or date ranges behind the series. */
  bands?: ChartBand[]
  /** Dated notes, `at` being `YYYY-MM-DD`, drawn on the chart and so in its downloads. */
  annotations?: { at: string; text: string }[]
  /** A value kind per `measure`, for answers whose measures have different units. */
  seriesKinds?: Record<string, ValueKind>
  /** How this answer collapses over its range, when the query cannot say. */
  reduction?: Reduction
  ariaLabel?: string
  ariaDescription?: string
}
