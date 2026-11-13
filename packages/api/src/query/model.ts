import type { CalendarDate } from "@internationalized/date"

import type { Aggregation, QueryGrain, TimeGrain } from "../wire/definition"
import type { Dimension } from "./dimensions"
import type { FilterGroup } from "./filters"

export type { QueryGrain, TimeGrain } from "../wire/definition"

export const METRIC_ROUTES = [
  "events",
  "page-views",
  "acquisition",
  "sessions",
  "users",
  "stickiness",
  "lifecycle",
  "retention",
  "funnel",
  "paths",
  "feature-adoption",
  "conversion",
  "revenue",
  "organizations",
  "experiments",
  "experiments/conversion",
  "experiments/funnel",
  "custom",
] as const
export type MetricRoute = (typeof METRIC_ROUTES)[number]

export type GroupBy = [Dimension] | [Dimension, Dimension]

/** A retention cohort's length: a UTC day, an ISO week (Monday to Sunday) or a calendar month. */
export const RETENTION_PERIODS = ["day", "week", "month"] as const
export type RetentionPeriod = (typeof RETENTION_PERIODS)[number]

/**
 * What `/metrics/acquisition` counts. `converted_users` and `conversion_rate` (kansoku's IR-5)
 * attribute each person who did one of `conversionEvents` to their first selected visit in the
 * range; the rate's denominator is the people that visit selection chose.
 */
export const ACQUISITION_MEASURES = [
  "sessions",
  "users",
  "converted_users",
  "conversion_rate",
] as const
export type AcquisitionMeasure = (typeof ACQUISITION_MEASURES)[number]

export function isConversionMeasure(measure: string | undefined): boolean {
  return measure === "converted_users" || measure === "conversion_rate"
}

/**
 * The half-open UTC range `[from, to)`, a grain (or `none`, the whole range, where the route
 * accepts it), up to two dimensions, and AND-ed filter groups.
 */
export interface QueryCommon {
  from: CalendarDate
  to: CalendarDate
  timeGrain?: QueryGrain
  groupBy?: GroupBy
  filters: FilterGroup[]
}

export type AggregateTarget = "users" | "organizations"
export type OrganizationAttribution = "event" | "user_organization"
export type FunnelMode = "sequential" | "strict" | "any_order"
export type FunnelCounting = "uniques" | "totals"
export type FunnelMeasure = "count" | "time_to_convert"

export interface FunnelOptions {
  steps: string[]
  window?: number
  mode?: FunnelMode
  counting?: FunnelCounting
  /** `first_touch`, `last_touch`, `step:<n>`, or (ordinary funnel) `event`, `user_organization`. */
  attribution?: string
  measure?: FunnelMeasure
  exclude?: string[]
}

export type MetricQuery = QueryCommon &
  (
    | { route: "events" | "revenue" }
    | { route: "page-views" | "stickiness" | "lifecycle"; includeBots?: boolean }
    | {
        route: "acquisition"
        measure?: AcquisitionMeasure
        /** The events a conversion measure counts; required for those, absent otherwise. */
        conversionEvents?: string[]
        includeBots?: boolean
      }
    | {
        route: "sessions"
        measure?: "count" | "bounce_rate" | "average_duration_seconds"
        /** Only whole sessions with at least one retained event of any of these names (IR-14). */
        containsEvent?: string[]
        includeBots?: boolean
      }
    | {
        route: "users"
        window?: "calendar" | "rolling7" | "rolling30"
        includeBots?: boolean
        aggregate?: AggregateTarget
        attribution?: OrganizationAttribution
      }
    | {
        route: "feature-adoption" | "conversion" | "organizations"
        aggregate?: AggregateTarget
        attribution?: OrganizationAttribution
      }
    | {
        route: "retention"
        /** Offsets in units of `period` (days, weeks or months); offset 0 is the cohort size. */
        days?: number[]
        /** The cohort period (kansoku's IR-20); absent is a day. */
        period?: RetentionPeriod
        /** The event that puts a person in a cohort; absent is any matching activity. */
        startEvent?: string
        /** The event that counts as coming back; absent is any matching activity. */
        returnEvent?: string
        /** Filters on the start event only; `filters` applies to both sides. */
        startFilters?: FilterGroup[]
        /** Filters on the return event only. */
        returnFilters?: FilterGroup[]
        mode?: "on" | "on_or_after"
        cohort?: "window" | "lifetime"
        includeBots?: boolean
        aggregate?: AggregateTarget
        attribution?: OrganizationAttribution
      }
    | ({ route: "funnel"; aggregate?: AggregateTarget } & FunnelOptions)
    | {
        route: "paths"
        start?: string
        end?: string
        by?: "event" | "route"
        steps?: number
        top?: number
        window?: number
        events?: string[]
        exclude?: string[]
      }
    | { route: "experiments"; experiment?: string; measure?: "exposures" | "diagnostics" }
    | { route: "experiments/conversion"; experiment: string; event: string }
    | ({ route: "experiments/funnel"; experiment: string } & FunnelOptions)
    | {
        route: "custom"
        metric?: string
        events?: string[]
        aggregation?: Aggregation
        property?: string
        /** A `percentile`'s quantile, strictly between 0 and 1; no other aggregation takes one. */
        quantile?: number
        denominatorEvents?: string[]
        denominatorAggregation?: Aggregation
      }
  )

/** The query of one route; several routes share a variant, so this narrows its `route` too. */
export type MetricQueryOf<Route extends MetricRoute> = MetricQuery extends infer Variant
  ? Variant extends { route: infer Routes }
    ? Route extends Routes
      ? Omit<Variant, "route"> & { route: Route }
      : never
    : never
  : never

/** What a route accepts besides its own options, from kansoku's parameter table. */
export interface RouteCapabilities {
  grains: readonly TimeGrain[]
  /** kansoku's default grain, dropped from the wire and from query keys. */
  defaultGrain?: TimeGrain
  groupBy: boolean
  /** Observes complete UTC days: `to` must be no later than today. */
  closedDay: boolean
  /** Accepts `session:<attribute>` filters and grouping (kansoku's IR-9). */
  sessionDimensions?: true
  /** Accepts `timeGrain=none`, one `bucket: null` point per group for the range (kansoku's IR-4). */
  wholeRange?: true
}

const ALL_GRAINS: readonly TimeGrain[] = ["hour", "day", "week", "month"]
const standard: RouteCapabilities = {
  grains: ALL_GRAINS,
  defaultGrain: "day",
  groupBy: true,
  closedDay: false,
}
const dayOnly: RouteCapabilities = {
  grains: ["day"],
  defaultGrain: "day",
  groupBy: true,
  closedDay: true,
}
const noGrain: RouteCapabilities = { grains: [], groupBy: true, closedDay: false }

export const ROUTE_CAPABILITIES: Record<MetricRoute, RouteCapabilities> = {
  events: { ...standard, wholeRange: true },
  "page-views": { ...standard, sessionDimensions: true, wholeRange: true },
  acquisition: { ...standard, wholeRange: true },
  sessions: { ...standard, wholeRange: true },
  users: { ...standard, closedDay: true, sessionDimensions: true, wholeRange: true },
  stickiness: dayOnly,
  lifecycle: dayOnly,
  retention: dayOnly,
  funnel: noGrain,
  paths: { grains: [], groupBy: false, closedDay: false },
  "feature-adoption": standard,
  conversion: noGrain,
  revenue: standard,
  organizations: standard,
  experiments: { ...standard, grains: ["day", "week", "month"] },
  "experiments/conversion": noGrain,
  "experiments/funnel": noGrain,
  custom: { ...standard, sessionDimensions: true, wholeRange: true },
}

/**
 * Whether a query may ask for the whole range: the route accepts it, `users` only with the
 * calendar window, and `custom` not for a ratio (kansoku's "Whole-range totals").
 */
export function acceptsWholeRange(query: {
  route: MetricRoute
  window?: unknown
  aggregation?: unknown
  denominatorEvents?: readonly string[] | undefined
}): boolean {
  if (ROUTE_CAPABILITIES[query.route].wholeRange !== true) return false
  if (query.route === "users") return query.window === undefined || query.window === "calendar"
  if (query.route === "custom") {
    return query.aggregation !== "ratio" && query.denominatorEvents === undefined
  }
  return true
}

/**
 * The routes that accept kansoku's `user_id` filter (its IR-18): events by their resolved user,
 * sessions and acquisition by the first resolved user of the session. Every other route rejects it.
 */
export const USER_FILTER_ROUTES: ReadonlySet<MetricRoute> = new Set<MetricRoute>([
  "events",
  "page-views",
  "users",
  "sessions",
  "acquisition",
  "revenue",
  "feature-adoption",
  "custom",
])

export function acceptsUserFilter(route: MetricRoute): boolean {
  return USER_FILTER_ROUTES.has(route)
}

/** Whether a route selects events by the visit they belong to with `session:<attribute>`. */
export function acceptsSessionDimensions(route: MetricRoute): boolean {
  return ROUTE_CAPABILITIES[route].sessionDimensions === true
}

export function isClosedDayRoute(route: MetricRoute): boolean {
  return ROUTE_CAPABILITIES[route].closedDay
}

/** The wire path of a route, for example `/metrics/experiments/conversion`. */
export function routePath(route: MetricRoute): string {
  return `/metrics/${route}`
}
