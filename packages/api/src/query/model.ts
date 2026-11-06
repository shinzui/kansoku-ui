import type { CalendarDate } from "@internationalized/date"

import type { Aggregation, TimeGrain } from "../wire/definition"
import type { Dimension } from "./dimensions"
import type { FilterGroup } from "./filters"

export type { TimeGrain } from "../wire/definition"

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

/** The half-open UTC range `[from, to)`, a grain, up to two dimensions, and AND-ed filter groups. */
export interface QueryCommon {
  from: CalendarDate
  to: CalendarDate
  timeGrain?: TimeGrain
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
    | { route: "acquisition"; measure?: "sessions" | "users"; includeBots?: boolean }
    | {
        route: "sessions"
        measure?: "count" | "bounce_rate" | "average_duration_seconds"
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
        days?: number[]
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
  events: standard,
  "page-views": { ...standard, sessionDimensions: true },
  acquisition: standard,
  sessions: standard,
  users: { ...standard, closedDay: true, sessionDimensions: true },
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
  custom: { ...standard, sessionDimensions: true },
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
