import {
  fromSearch,
  type MetricQuery,
  type MetricQuerySearch,
  metricQuerySearchSchema,
} from "@kansoku-ui/api"
import { CHART_KINDS, type ChartKind } from "@kansoku-ui/charts"
import { z } from "zod"

import { type Compose, composeSchema } from "./composition"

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
}

/** The query alone: chart options must not change a cache key or reach the server. */
export function queryOfState(state: MetricQuerySearch): MetricQuery {
  return fromSearch(metricQuerySearchSchema.parse(state))
}
