import { type MetricRoute, ROUTE_CAPABILITIES, type TimeGrain } from "@kansoku-ui/api"
import type { ValueKind } from "@kansoku-ui/charts"

export type CoveredRoute = Extract<
  MetricRoute,
  | "events"
  | "page-views"
  | "acquisition"
  | "sessions"
  | "users"
  | "stickiness"
  | "lifecycle"
  | "feature-adoption"
  | "conversion"
  | "revenue"
  | "organizations"
  | "custom"
>

export type Namespace = "builtin" | "prop" | "user" | "org" | "cohort" | "session"

const EVERY_NAMESPACE: readonly Namespace[] = ["builtin", "prop", "user", "org", "cohort"]
/** Page views, users and custom also select events by their visit (`session:<attribute>`). */
const WITH_SESSION: readonly Namespace[] = [...EVERY_NAMESPACE, "session"]
const NO_PROPERTIES: readonly Namespace[] = ["builtin", "user", "org", "cohort"]

export interface RouteOption {
  name: "includeBots" | "measure" | "window" | "aggregate"
  label: string
  /** Enum values; a route's first is kansoku's default. Absent for a boolean option. */
  values?: readonly { id: string; label: string }[]
}

export interface RouteCapability {
  label: string
  description: string
  namespaces: readonly Namespace[]
  options: readonly RouteOption[]
  defaultGroupBy?: string
  /** Events the route reads, which scope `prop:` dimensions; absent when the query decides. */
  impliedEvents?: readonly string[]
  /** The value kind for formatting; a measure can override it. */
  valueKind: ValueKind | ((measure: string | undefined) => ValueKind)
  /** Each point is a measure or status, so folding into `(other)` would lose meaning. */
  measureStructured: boolean
  /** A value kind per measure of an answer whose measures have different units. */
  seriesKinds?: Record<string, ValueKind>
}

const INCLUDE_BOTS: RouteOption = { name: "includeBots", label: "Include bots" }
const AGGREGATE: RouteOption = {
  name: "aggregate",
  label: "Count",
  values: [
    { id: "users", label: "Users" },
    { id: "organizations", label: "Organizations" },
  ],
}

/** What the explorer offers per route. `validateBounds` stays the authority on limits. */
export const routeCapabilities: Record<CoveredRoute, RouteCapability> = {
  events: {
    label: "Events",
    description: "Distinct events across all event names.",
    namespaces: EVERY_NAMESPACE,
    options: [],
    valueKind: "count",
    measureStructured: false,
  },
  "page-views": {
    label: "Page views",
    description: "Distinct page_view events.",
    namespaces: WITH_SESSION,
    options: [INCLUDE_BOTS],
    impliedEvents: ["page_view"],
    valueKind: "count",
    measureStructured: false,
  },
  acquisition: {
    label: "Acquisition",
    description:
      "Sessions, users, or conversions by first-touch attribution: each converting person counts toward their first visit in the range.",
    namespaces: NO_PROPERTIES,
    options: [
      {
        name: "measure",
        label: "Measure",
        values: [
          { id: "sessions", label: "Sessions" },
          { id: "users", label: "Users" },
          { id: "converted_users", label: "Converted users" },
          { id: "conversion_rate", label: "Conversion rate" },
        ],
      },
      INCLUDE_BOTS,
    ],
    defaultGroupBy: "channel",
    valueKind: (measure) => (measure === "conversion_rate" ? "ratio" : "count"),
    measureStructured: false,
  },
  sessions: {
    label: "Sessions",
    description: "Whole web sessions: count, bounce rate, or observed duration.",
    namespaces: NO_PROPERTIES,
    options: [
      {
        name: "measure",
        label: "Measure",
        values: [
          { id: "count", label: "Count" },
          { id: "bounce_rate", label: "Bounce rate" },
          { id: "average_duration_seconds", label: "Average duration" },
        ],
      },
      INCLUDE_BOTS,
    ],
    valueKind: (measure) =>
      measure === "bounce_rate"
        ? "ratio"
        : measure === "average_duration_seconds"
          ? "seconds"
          : "count",
    measureStructured: true,
  },
  users: {
    label: "Users",
    description: "Exact active subjects, calendar or rolling.",
    namespaces: WITH_SESSION,
    options: [
      {
        name: "window",
        label: "Window",
        values: [
          { id: "calendar", label: "Calendar" },
          { id: "rolling7", label: "Rolling 7 days" },
          { id: "rolling30", label: "Rolling 30 days" },
        ],
      },
      AGGREGATE,
      INCLUDE_BOTS,
    ],
    valueKind: "count",
    measureStructured: false,
  },
  stickiness: {
    label: "Stickiness",
    description: "Daily active, rolling 30-day active, and their ratio.",
    namespaces: EVERY_NAMESPACE,
    options: [INCLUDE_BOTS],
    valueKind: "count",
    measureStructured: true,
    seriesKinds: { ratio: "ratio" },
  },
  lifecycle: {
    label: "Lifecycle",
    description: "New, returning, resurrecting, and dormant subjects per day.",
    namespaces: EVERY_NAMESPACE,
    options: [INCLUDE_BOTS],
    valueKind: "count",
    measureStructured: true,
  },
  "feature-adoption": {
    label: "Feature adoption",
    description: "Exact users emitting feature_used.",
    namespaces: EVERY_NAMESPACE,
    options: [AGGREGATE],
    defaultGroupBy: "prop:feature",
    impliedEvents: ["feature_used"],
    valueKind: "count",
    measureStructured: false,
  },
  conversion: {
    label: "Signup conversion",
    description: "Ordered signup completers among starters, over the whole range.",
    namespaces: NO_PROPERTIES,
    options: [AGGREGATE],
    valueKind: "ratio",
    measureStructured: false,
  },
  revenue: {
    label: "Revenue",
    description: "Sum of amount on payment_completed.",
    namespaces: EVERY_NAMESPACE,
    options: [],
    impliedEvents: ["payment_completed"],
    valueKind: "amount",
    measureStructured: false,
  },
  organizations: {
    label: "Organizations",
    description: "Exact organizations per bucket.",
    namespaces: EVERY_NAMESPACE,
    options: [],
    valueKind: "count",
    measureStructured: false,
  },
  custom: {
    label: "Custom",
    description: "A saved definition, or an ad-hoc aggregation over events.",
    namespaces: WITH_SESSION,
    options: [],
    valueKind: "count",
    measureStructured: false,
  },
}

export const COVERED_ROUTES = Object.keys(routeCapabilities) as CoveredRoute[]

export function isCoveredRoute(route: string): route is CoveredRoute {
  return route in routeCapabilities
}

/** The grains a route accepts, narrowed by what its options allow. */
export function grainsFor(route: MetricRoute, window?: string): readonly TimeGrain[] {
  if (route === "users" && (window === "rolling7" || window === "rolling30")) return ["day"]
  return ROUTE_CAPABILITIES[route].grains
}

export function valueKindFor(route: CoveredRoute, measure: string | undefined): ValueKind {
  const { valueKind } = routeCapabilities[route]
  return typeof valueKind === "function" ? valueKind(measure) : valueKind
}

/** The routes a saved definition can express. */
export const DEFINABLE_ROUTES: ReadonlySet<string> = new Set([
  "events",
  "page-views",
  "revenue",
  "feature-adoption",
  "custom",
])
