import { z } from "zod"

import { MAX_POINTS } from "../limits"

/** `bucket` is null (or absent on the wire) for an unbucketed answer; null and "" group values are distinct. */
export const metricPoint = z.object({
  bucket: z.string().nullable().default(null),
  group: z.record(z.string(), z.string().nullable()),
  value: z.number(),
})
export type MetricPoint = z.infer<typeof metricPoint>

export const metricResult = z.object({
  metric: z.string(),
  points: z.array(metricPoint).max(MAX_POINTS),
})
export type MetricResult = z.infer<typeof metricResult>
