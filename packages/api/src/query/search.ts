import { CalendarDate, parseDate } from "@internationalized/date"
import { z } from "zod"

import { aggregation, metricFilterTerm, queryGrain } from "../wire"
import { type Dimension, isDimension } from "./dimensions"
import { ACQUISITION_MEASURES, type GroupBy, type MetricQuery, RETENTION_PERIODS } from "./model"

const calendarDateText = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((text) => {
    try {
      parseDate(text)
      return true
    } catch {
      return false
    }
  }, "not a calendar date")

const dimension = z.custom<Dimension>(
  (value) => typeof value === "string" && isDimension(value),
  "unknown dimension",
)

const filterGroups = z.array(z.object({ terms: z.array(metricFilterTerm).min(1) }))

const common = z.object({
  from: calendarDateText,
  to: calendarDateText,
  timeGrain: queryGrain.optional(),
  groupBy: z.array(dimension).min(1).max(2).optional(),
  filters: z.array(z.object({ terms: z.array(metricFilterTerm).min(1) })).default([]),
})

const includeBots = z.boolean().optional()
const aggregate = z.enum(["users", "organizations"]).optional()
const orgAttribution = z.enum(["event", "user_organization"]).optional()
const funnelOptions = {
  steps: z.array(z.string()).min(1),
  window: z.number().int().optional(),
  mode: z.enum(["sequential", "strict", "any_order"]).optional(),
  counting: z.enum(["uniques", "totals"]).optional(),
  attribution: z.string().optional(),
  measure: z.enum(["count", "time_to_convert"]).optional(),
  exclude: z.array(z.string()).optional(),
}

/**
 * The URL search-parameter mirror of `MetricQuery`, and the form queries take across the server
 * boundary: dates as `YYYY-MM-DD` strings (`CalendarDate` instances do not serialize), route
 * options flattened beside the common fields.
 */
export const metricQuerySearchSchema = z.discriminatedUnion("route", [
  common.extend({ route: z.literal("events") }),
  common.extend({ route: z.literal("revenue") }),
  common.extend({ route: z.literal("page-views"), includeBots }),
  common.extend({ route: z.literal("stickiness"), includeBots }),
  common.extend({ route: z.literal("lifecycle"), includeBots }),
  common.extend({
    route: z.literal("acquisition"),
    measure: z.enum(ACQUISITION_MEASURES).optional(),
    conversionEvents: z.array(z.string()).optional(),
    includeBots,
  }),
  common.extend({
    route: z.literal("sessions"),
    measure: z.enum(["count", "bounce_rate", "average_duration_seconds"]).optional(),
    containsEvent: z.array(z.string()).optional(),
    includeBots,
  }),
  common.extend({
    route: z.literal("users"),
    window: z.enum(["calendar", "rolling7", "rolling30"]).optional(),
    includeBots,
    aggregate,
    attribution: orgAttribution,
  }),
  common.extend({
    route: z.literal("feature-adoption"),
    aggregate,
    attribution: orgAttribution,
  }),
  common.extend({ route: z.literal("conversion"), aggregate, attribution: orgAttribution }),
  common.extend({ route: z.literal("organizations"), aggregate, attribution: orgAttribution }),
  common.extend({
    route: z.literal("retention"),
    days: z.array(z.number().int()).optional(),
    period: z.enum(RETENTION_PERIODS).optional(),
    startEvent: z.string().min(1).optional(),
    returnEvent: z.string().min(1).optional(),
    startFilters: filterGroups.optional(),
    returnFilters: filterGroups.optional(),
    mode: z.enum(["on", "on_or_after"]).optional(),
    cohort: z.enum(["window", "lifetime"]).optional(),
    includeBots,
    aggregate,
    attribution: orgAttribution,
  }),
  common.extend({ route: z.literal("funnel"), aggregate, ...funnelOptions }),
  common.extend({
    route: z.literal("paths"),
    start: z.string().optional(),
    end: z.string().optional(),
    by: z.enum(["event", "route"]).optional(),
    steps: z.number().int().optional(),
    top: z.number().int().optional(),
    window: z.number().int().optional(),
    events: z.array(z.string()).optional(),
    exclude: z.array(z.string()).optional(),
  }),
  common.extend({
    route: z.literal("experiments"),
    experiment: z.string().optional(),
    measure: z.enum(["exposures", "diagnostics"]).optional(),
  }),
  common.extend({
    route: z.literal("experiments/conversion"),
    experiment: z.string(),
    event: z.string(),
  }),
  common.extend({
    route: z.literal("experiments/funnel"),
    experiment: z.string(),
    ...funnelOptions,
  }),
  common.extend({
    route: z.literal("custom"),
    metric: z.string().optional(),
    events: z.array(z.string()).optional(),
    aggregation: aggregation.optional(),
    property: z.string().optional(),
    quantile: z.number().gt(0).lt(1).optional(),
    denominatorEvents: z.array(z.string()).optional(),
    denominatorAggregation: aggregation.optional(),
  }),
])
export type MetricQuerySearch = z.infer<typeof metricQuerySearchSchema>

function withoutUndefined<Value extends object>(value: Value): Value {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as Value
}

export function toSearch(query: MetricQuery): MetricQuerySearch {
  return withoutUndefined({
    ...query,
    from: query.from.toString(),
    to: query.to.toString(),
  }) as MetricQuerySearch
}

export function fromSearch(search: MetricQuerySearch): MetricQuery {
  return withoutUndefined({
    ...search,
    from: parseDate(search.from) as CalendarDate,
    to: parseDate(search.to) as CalendarDate,
    groupBy: search.groupBy as GroupBy | undefined,
  }) as MetricQuery
}
