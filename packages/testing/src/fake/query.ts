import {
  acceptsSessionDimensions,
  type FilterGroup,
  MAX_RANGE_DAYS,
  type MetricRoute,
  parseDimension,
  type QueryGrain,
  parseFilterGrammar,
  ROUTE_CAPABILITIES,
  type TimeGrain,
  validateFilterGroups,
  WHOLE_RANGE,
} from "@kansoku-ui/api"

import { badRequest } from "./problems"
import { canonicalQuery, fnv1a64, rng } from "./seed"

/** A parsed request: everything a route module needs, and the seed of its synthetic answer. */
export interface ParsedQuery {
  route: MetricRoute
  params: URLSearchParams
  from: Date
  to: Date
  /** A bucketing grain, `none` for the whole range (kansoku's IR-4), or null for no buckets. */
  timeGrain: QueryGrain | null
  groupBy: string[]
  filters: FilterGroup[]
  includeBots: boolean
  seed: bigint
  /** The share of the population cohort filters leave; 1 without any. */
  cohortScale: number
}

/** A cohort's stable share of everyone, derived from its id alone. */
export function fractionOf(id: string): number {
  return 0.15 + 0.45 * rng(fnv1a64(id), "cohort-fraction")
}

const COHORT_GROUP_PREFIX = "cohort:"

const isCohortFilter = (group: FilterGroup) =>
  group.terms.length > 0 && group.terms.every((term) => term.dimension === "cohort")

/**
 * What a cohort leaves out of the seed: a filtered or split answer starts from the unfiltered one,
 * so a cohort is never larger than everyone and `in` plus `out` is the total.
 */
function seedParams(params: URLSearchParams, filters: readonly FilterGroup[]): URLSearchParams {
  const seeded = new URLSearchParams(params)
  // The whole range collapses the daily series, so it starts from the daily query's seed.
  if (seeded.get("timeGrain") === WHOLE_RANGE) seeded.set("timeGrain", "day")
  seeded.delete("filter")
  for (const [index, text] of params.getAll("filter").entries()) {
    const group = filters[index]
    if (group && !isCohortFilter(group)) seeded.append("filter", text)
  }
  const groupBy = params.get("groupBy")
  if (groupBy !== null) {
    const kept = groupBy.split(",").filter((name) => !name.startsWith(COHORT_GROUP_PREFIX))
    if (kept.length > 0) seeded.set("groupBy", kept.join(","))
    else seeded.delete("groupBy")
  }
  return seeded
}

function cohortScaleOf(filters: readonly FilterGroup[]): number {
  let scale = 1
  for (const group of filters) {
    if (!isCohortFilter(group)) continue
    for (const term of group.terms) {
      if (term.op !== "eq" && term.op !== "neq") continue
      const fraction = fractionOf(String(term.value))
      scale *= term.op === "eq" ? fraction : 1 - fraction
    }
  }
  return scale
}

/** Every cohort a query names, to refuse one that does not exist as kansoku does. */
export function referencedCohorts(query: ParsedQuery): string[] {
  const named = query.groupBy
    .filter((name) => name.startsWith(COHORT_GROUP_PREFIX))
    .map((name) => name.slice(COHORT_GROUP_PREFIX.length))
  for (const group of query.filters) {
    for (const term of group.terms) {
      if (term.dimension !== "cohort") continue
      if (Array.isArray(term.value)) named.push(...term.value.map(String))
      else if (term.value !== undefined) named.push(String(term.value))
    }
  }
  return [...new Set(named)]
}

const COMMON = ["from", "to"]
const STANDARD = [...COMMON, "groupBy", "timeGrain", "filter"]
const FUNNEL = [
  ...COMMON,
  "steps",
  "window",
  "mode",
  "measure",
  "counting",
  "attribution",
  "exclude",
  "groupBy",
  "filter",
]

/** The parameters each route accepts, from kansoku's served API. */
const ACCEPTED: Record<MetricRoute, readonly string[]> = {
  events: STANDARD,
  revenue: STANDARD,
  "page-views": [...STANDARD, "includeBots"],
  stickiness: [...STANDARD, "includeBots"],
  lifecycle: [...STANDARD, "includeBots"],
  acquisition: [...STANDARD, "measure", "conversionEvents", "includeBots"],
  sessions: [...STANDARD, "measure", "containsEvent", "includeBots"],
  users: [...STANDARD, "window", "includeBots", "aggregate", "attribution"],
  "feature-adoption": [...STANDARD, "aggregate", "attribution"],
  conversion: [...STANDARD, "aggregate", "attribution"],
  organizations: [...STANDARD, "aggregate", "attribution"],
  retention: [
    ...STANDARD,
    "days",
    "mode",
    "cohort",
    "includeBots",
    "aggregate",
    "attribution",
    // kansoku's IR-20 proposal: period cohorts and separate start and return events.
    "period",
    "startEvent",
    "returnEvent",
    "startFilter",
    "returnFilter",
  ],
  funnel: [...FUNNEL, "aggregate"],
  paths: [...COMMON, "start", "end", "steps", "top", "window", "events", "exclude", "by", "filter"],
  experiments: [...COMMON, "experiment", "timeGrain", "measure", "groupBy", "filter"],
  "experiments/conversion": [...COMMON, "experiment", "event", "groupBy", "filter"],
  "experiments/funnel": [...FUNNEL, "experiment"],
  custom: [
    ...STANDARD,
    "metric",
    "events",
    "aggregation",
    "property",
    "quantile",
    "denominatorEvents",
    "denominatorAggregation",
  ],
}

function repeatable(route: MetricRoute, name: string): boolean {
  if (name === "filter") return true
  if (route === "retention" && (name === "startFilter" || name === "returnFilter")) return true
  return name === "exclude" && (route === "funnel" || route === "experiments/funnel")
}

const DAY_MS = 86_400_000

function parseUtcDate(text: string | null, name: string): Date {
  if (text === null) throw badRequest("invalid_query_parameter", `${name} is required`)
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  const date = match ? new Date(`${text}T00:00:00Z`) : new Date(Number.NaN)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== text) {
    throw badRequest("invalid_date_range", `${name} must be a calendar date, YYYY-MM-DD`)
  }
  return date
}

function parseGrain(route: MetricRoute, text: string | null): QueryGrain | null {
  const capabilities = ROUTE_CAPABILITIES[route]
  if (text === null) return capabilities.defaultGrain ?? null
  // Route options that refuse the whole range (a rolling window, a ratio) are checked by the route.
  if (text === WHOLE_RANGE) {
    if (capabilities.wholeRange !== true) {
      throw badRequest("invalid_query_parameter", `${route} does not support timeGrain=none`)
    }
    return WHOLE_RANGE
  }
  if (!(["hour", "day", "week", "month"] as const).includes(text as TimeGrain)) {
    throw badRequest("invalid_query_parameter", `unknown timeGrain ${text}`)
  }
  if (!capabilities.grains.includes(text as TimeGrain)) {
    throw badRequest("invalid_query_parameter", `${route} does not support timeGrain=${text}`)
  }
  return text as TimeGrain
}

function parseGroupBy(text: string | null): string[] {
  if (text === null) return []
  const names = text.split(",")
  if (names.length > 2 || new Set(names).size !== names.length) {
    throw badRequest("invalid_query_parameter", "groupBy takes one or two distinct dimensions")
  }
  for (const name of names) {
    const parsed = parseDimension(name)
    if (!parsed.ok) throw badRequest("invalid_query_parameter", parsed.error)
  }
  return names
}

export function parseFilters(raw: readonly string[]): FilterGroup[] {
  let filters: FilterGroup[]
  try {
    filters = raw.map((text) => {
      const group = parseFilterGrammar(text)
      for (const term of group.terms) {
        if ("or" in term) throw new Error("nested OR groups are rejected")
      }
      return group
    })
  } catch (error) {
    throw badRequest("invalid_filter", error instanceof Error ? error.message : String(error))
  }
  const [problem] = validateFilterGroups(filters)
  if (problem) throw badRequest("invalid_filter", problem.message)
  return filters
}

/** Only page views, users and custom select events by their visit; other routes reject it. */
function rejectSessionDimensions(
  route: MetricRoute,
  groupBy: readonly string[],
  filters: readonly FilterGroup[],
): void {
  if (acceptsSessionDimensions(route)) return
  const grouped = groupBy.find((name) => name.startsWith("session:"))
  if (grouped) {
    throw badRequest("invalid_query_parameter", `${route} does not accept ${grouped}`)
  }
  for (const group of filters) {
    for (const term of group.terms) {
      if ("dimension" in term && term.dimension.startsWith("session:")) {
        throw badRequest("invalid_filter", `${route} does not accept ${term.dimension}`)
      }
    }
  }
}

function parseBoolean(text: string | null, name: string): boolean {
  if (text === null) return false
  if (text === "true") return true
  if (text === "false") return false
  throw badRequest("invalid_query_parameter", `${name} must be true or false`)
}

/** Parses the common contract exactly as kansoku documents it. */
export function parseQuery(route: MetricRoute, params: URLSearchParams): ParsedQuery {
  const accepted = ACCEPTED[route]
  for (const name of new Set(params.keys())) {
    if (!accepted.includes(name)) {
      throw badRequest("unsupported_query_parameter", `${route} does not accept ${name}`)
    }
    if (params.getAll(name).length > 1 && !repeatable(route, name)) {
      throw badRequest("invalid_query_parameter", `${name} may not repeat`)
    }
  }
  const from = parseUtcDate(params.get("from"), "from")
  const to = parseUtcDate(params.get("to"), "to")
  if (to.getTime() <= from.getTime()) {
    throw badRequest("invalid_date_range", "to must be later than from")
  }
  if ((to.getTime() - from.getTime()) / DAY_MS > MAX_RANGE_DAYS) {
    throw badRequest("query_range_too_large", `the range is at most ${MAX_RANGE_DAYS} days`)
  }
  if (ROUTE_CAPABILITIES[route].closedDay) {
    const today = new Date(new Date().toISOString().slice(0, 10))
    if (to.getTime() > today.getTime()) {
      throw badRequest(
        "unclosed_observation_window",
        "the exclusive to must be no later than the current UTC date",
      )
    }
  }
  const filters = parseFilters(params.getAll("filter"))
  const groupBy = parseGroupBy(params.get("groupBy"))
  rejectSessionDimensions(route, groupBy, filters)
  return {
    route,
    params,
    from,
    to,
    timeGrain: parseGrain(route, params.get("timeGrain")),
    groupBy,
    filters,
    includeBots: parseBoolean(params.get("includeBots"), "includeBots"),
    seed: fnv1a64(canonicalQuery(route, seedParams(params, filters))),
    cohortScale: cohortScaleOf(filters),
  }
}

/**
 * The seed the query would have without some parameters, so two questions that differ only there
 * (converted users and conversion rate) start from the same synthetic visits.
 */
export function seedWithout(query: ParsedQuery, names: readonly string[]): bigint {
  const params = new URLSearchParams(query.params)
  for (const name of names) params.delete(name)
  return fnv1a64(canonicalQuery(query.route, seedParams(params, query.filters)))
}

/** The enum values a route option accepts; anything else is a permanent 400. */
export function enumParam<Value extends string>(
  query: ParsedQuery,
  name: string,
  values: readonly Value[],
  fallback: Value,
): Value {
  const text = query.params.get(name)
  if (text === null) return fallback
  if (!values.includes(text as Value)) {
    throw badRequest("invalid_query_parameter", `unknown ${name} ${text}`)
  }
  return text as Value
}
