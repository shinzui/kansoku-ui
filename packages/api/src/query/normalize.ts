import type { MetricQuery, MetricRoute } from "./model"
import { ROUTE_CAPABILITIES } from "./model"
import { DEFAULT_RETENTION_OFFSETS, retentionPeriodOf } from "./retention-period"
import { toSearch } from "./search"

const AGGREGATE_DEFAULT = { aggregate: "users" }
const FUNNEL_DEFAULTS = { mode: "sequential", counting: "uniques", measure: "count" }

/** kansoku's documented defaults, per route; a query spelling one out asks the same question. */
const ROUTE_DEFAULTS: Partial<Record<MetricRoute, Record<string, unknown>>> = {
  acquisition: { measure: "sessions" },
  sessions: { measure: "count" },
  users: { window: "calendar", ...AGGREGATE_DEFAULT },
  "feature-adoption": AGGREGATE_DEFAULT,
  conversion: AGGREGATE_DEFAULT,
  organizations: { aggregate: "organizations" },
  // `days` defaults by period: see `normalizeQuery`.
  retention: {
    period: "day",
    mode: "on",
    cohort: "window",
    ...AGGREGATE_DEFAULT,
  },
  funnel: { ...FUNNEL_DEFAULTS, ...AGGREGATE_DEFAULT },
  "experiments/funnel": FUNNEL_DEFAULTS,
  paths: { by: "event", steps: 5, top: 10 },
  experiments: { measure: "exposures" },
}

function isEmptyOrFalse(value: unknown): boolean {
  return value === undefined || value === false || (Array.isArray(value) && value.length === 0)
}

/**
 * A JSON-stable form for query keys: sorted keys with defaults dropped, so two equal questions
 * serialize identically.
 */
export function normalizeQuery(query: MetricQuery): Record<string, unknown> {
  const defaults: Record<string, unknown> = {
    timeGrain: ROUTE_CAPABILITIES[query.route].defaultGrain,
    ...ROUTE_DEFAULTS[query.route],
  }
  if (query.route === "retention")
    defaults.days = DEFAULT_RETENTION_OFFSETS[retentionPeriodOf(query)]
  const search = toSearch(query) as unknown as Record<string, unknown>
  // Any-of names: their order asks nothing different.
  if (query.route === "sessions" && query.containsEvent) {
    search.containsEvent = query.containsEvent.toSorted()
  }
  const entries = Object.entries(search)
    .filter(
      ([key, value]) =>
        !isEmptyOrFalse(value) && JSON.stringify(value) !== JSON.stringify(defaults[key]),
    )
    .toSorted(([left], [right]) => left.localeCompare(right))
  return Object.fromEntries(entries)
}
