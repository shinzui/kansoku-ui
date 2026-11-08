import { z } from "zod"

/** A grain that buckets time; every chart that formats a bucket takes one of these. */
export const timeGrain = z.enum(["hour", "day", "week", "month"])
export type TimeGrain = z.infer<typeof timeGrain>

/** kansoku's whole-range grain (IR-4): one `bucket: null` point per group for the whole range. */
export const WHOLE_RANGE = "none"
export type WholeRange = typeof WHOLE_RANGE

/** The grain a query or saved definition may ask for: a bucketing grain, or the whole range. */
export const queryGrain = z.enum([...timeGrain.options, WHOLE_RANGE])
export type QueryGrain = z.infer<typeof queryGrain>

export function isWholeRange(grain: QueryGrain | null | undefined): grain is WholeRange {
  return grain === WHOLE_RANGE
}

/** The grain as a bucketing grain, or undefined for the whole range (whose buckets are null). */
export function bucketGrain(grain: QueryGrain | null | undefined): TimeGrain | undefined {
  return grain === null || grain === undefined || grain === WHOLE_RANGE ? undefined : grain
}

/**
 * `ratio` is valid only on `/metrics/custom`; a saved simple definition uses the other five.
 * `percentile` (kansoku's IR-7) needs a numeric property and a `quantile` strictly between 0 and
 * 1, and is never a side of a ratio.
 */
export const aggregation = z.enum([
  "count",
  "unique_count",
  "sum",
  "average",
  "percentile",
  "ratio",
])
export type Aggregation = z.infer<typeof aggregation>

export const metricDefinition = z.object({
  name: z.string(),
  description: z.string().nullish(),
  eventNames: z.array(z.string()),
  aggregation,
  aggregationProperty: z.string().nullish(),
  /** The quantile of a `percentile` definition; absent from older definitions and other kinds. */
  quantile: z.number().nullish(),
  /** Grammar strings by contract: `dimension:op:value|…` or a JSON term. */
  filters: z.array(z.string()),
  groupBy: z.array(z.string()),
  timeGrain: queryGrain.nullish(),
})
export type MetricDefinition = z.infer<typeof metricDefinition>

export const ratioMetric = z.object({
  name: z.string(),
  description: z.string().nullish(),
  numerator: metricDefinition,
  denominator: metricDefinition,
})
export type RatioMetric = z.infer<typeof ratioMetric>

export const customDefinition = z.union([ratioMetric, metricDefinition])
export type CustomDefinition = z.infer<typeof customDefinition>

export function isRatioDefinition(definition: CustomDefinition): definition is RatioMetric {
  return "numerator" in definition
}

export const savedMetric = z.object({
  id: z.string(),
  definition: customDefinition,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type SavedMetric = z.infer<typeof savedMetric>
