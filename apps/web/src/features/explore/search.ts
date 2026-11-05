import {
  fromSearch,
  type MetricQuery,
  type MetricQuerySearch,
  metricQuerySearchSchema,
} from "@kansoku-ui/api"
import { type ChartBand, CHART_KINDS, type ChartKind } from "@kansoku-ui/charts"
import { z } from "zod"

import { type Compose, composeSchema } from "./composition"

const DAY = /^\d{4}-\d{2}-\d{2}$/
const LABEL_LIMIT = 24

/** A chart's view of a metric tab, beside the query's flat fields. */
const chartState = z.object({
  kind: z.enum(CHART_KINDS).optional(),
  hidden: z.array(z.string()).optional(),
  facet: z.boolean().optional(),
  compare: z.boolean().optional(),
  compose: composeSchema.optional(),
  top: z.number().int().min(2).max(50).optional(),
  labels: z.boolean().optional(),
  points: z.boolean().optional(),
  ma: z.number().int().min(2).max(90).optional(),
  cum: z.boolean().optional(),
  lines: z
    .array(z.object({ value: z.number(), label: z.string().max(LABEL_LIMIT).optional() }))
    .max(4)
    .optional(),
  bands: z
    .array(
      z.discriminatedUnion("axis", [
        z.object({
          axis: z.literal("y"),
          from: z.number(),
          to: z.number(),
          label: z.string().max(LABEL_LIMIT).optional(),
        }),
        z.object({
          axis: z.literal("x"),
          from: z.string().regex(DAY),
          to: z.string().regex(DAY),
          label: z.string().max(LABEL_LIMIT).optional(),
        }),
      ]),
    )
    .max(4)
    .optional(),
  notes: z
    .array(z.object({ at: z.string().regex(DAY), text: z.string().min(1).max(60) }))
    .max(12)
    .optional(),
})

export const metricTabSearchSchema = z.intersection(metricQuerySearchSchema, chartState)

export type MetricTabState = MetricQuerySearch & {
  kind?: ChartKind
  hidden?: string[]
  facet?: boolean
  compare?: boolean
  compose?: Compose
  /** Series kept before the rest fold into "(other)". */
  top?: number
  labels?: boolean
  points?: boolean
  /** A moving average's window, in buckets. */
  ma?: number
  /** Draw running totals. Wins over `ma` if a URL carries both. */
  cum?: boolean
  lines?: { value: number; label?: string }[]
  bands?: ChartBand[]
  notes?: { at: string; text: string }[]
}

/** The query alone: chart options must not change a cache key or reach the server. */
export function queryOfState(state: MetricQuerySearch): MetricQuery {
  return fromSearch(metricQuerySearchSchema.parse(state))
}
