import { z } from "zod"

export const timeGrain = z.enum(["hour", "day", "week", "month"])
export type TimeGrain = z.infer<typeof timeGrain>

/** `ratio` is valid only on `/metrics/custom`; a saved simple definition uses the other four. */
export const aggregation = z.enum(["count", "unique_count", "sum", "average", "ratio"])
export type Aggregation = z.infer<typeof aggregation>

export const metricDefinition = z.object({
  name: z.string(),
  description: z.string().nullish(),
  eventNames: z.array(z.string()),
  aggregation,
  aggregationProperty: z.string().nullish(),
  /** Grammar strings by contract: `dimension:op:value|…` or a JSON term. */
  filters: z.array(z.string()),
  groupBy: z.array(z.string()),
  timeGrain: timeGrain.nullish(),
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
