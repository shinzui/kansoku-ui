import type { CalendarDate } from "@internationalized/date"

import {
  CONVERSION_EVENT_NAME,
  MAX_CONTAINS_EVENTS,
  MAX_CONVERSION_EVENTS,
  MAX_CUSTOM_EVENTS,
  MAX_FILTER_GROUPS,
  MAX_FILTER_JSON_BYTES,
  MAX_FILTER_STRING_BYTES,
  MAX_FUNNEL_EXCLUSIONS,
  MAX_FUNNEL_STEPS,
  MAX_FUNNEL_WINDOW_SECONDS,
  MAX_IN_VALUES,
  MAX_OR_TERMS,
  MAX_PATH_EVENTS,
  MAX_PATH_STEPS,
  MAX_PATH_TOP,
  MAX_RANGE_DAYS,
  MAX_RETENTION_DAY,
  MAX_RETENTION_OFFSETS,
  MAX_USER_ID_VALUES,
} from "../limits"
import { isWholeRange } from "../wire/definition"
import { isDimension, USER_ID_DIMENSION } from "./dimensions"
import { type FilterGroup, type FilterTerm, filterGroupToJson } from "./filters"
import {
  acceptsWholeRange,
  type FunnelOptions,
  isConversionMeasure,
  type MetricQuery,
  acceptsUserFilter,
  type RetentionPeriod,
  ROUTE_CAPABILITIES,
} from "./model"
import { MAX_RETENTION_PERIOD_OFFSET, periodStart } from "./retention-period"

export interface BoundsProblem {
  field: string
  message: string
}

export type BoundsResult = { ok: true } | { ok: false; problems: BoundsProblem[] }

const encoder = new TextEncoder()
const utf8Size = (text: string) => encoder.encode(text).length

function checkDimension(term: FilterTerm, problems: BoundsProblem[]) {
  if (term.dimension.length === 0) {
    problems.push({ field: "filters", message: "A filter needs a dimension." })
  } else if (utf8Size(term.dimension) > MAX_FILTER_STRING_BYTES) {
    problems.push({
      field: "filters",
      message: `A filter dimension is limited to ${MAX_FILTER_STRING_BYTES} UTF-8 bytes.`,
    })
  }
}

/** `user_id` takes `eq`/`neq` with one nonempty ID, or `in` with 1 to 20; IDs are always text. */
function checkUserIdOperand(term: FilterTerm, problems: BoundsProblem[]) {
  const { op, value } = term
  const values = Array.isArray(value) ? value : value === undefined ? [] : [value]
  if (op !== "eq" && op !== "neq" && op !== "in") {
    problems.push({
      field: "filters",
      message: "A user ID filter is “is”, “is not” or “is any of”.",
    })
  } else if (values.some((id) => typeof id !== "string" || id.length === 0)) {
    problems.push({ field: "filters", message: "A user ID filter needs nonempty IDs." })
  } else if (op === "in" && (values.length === 0 || values.length > MAX_USER_ID_VALUES)) {
    problems.push({
      field: "filters",
      message: `A user ID filter takes 1 to ${MAX_USER_ID_VALUES} IDs.`,
    })
  } else if (op !== "in" && (Array.isArray(value) || values.length !== 1)) {
    problems.push({ field: "filters", message: "A user ID filter needs one ID." })
  }
}

function checkOperand(term: FilterTerm, problems: BoundsProblem[]) {
  if (term.dimension === USER_ID_DIMENSION) {
    checkUserIdOperand(term, problems)
    return
  }
  const label = `Filter on ${term.dimension}`
  const { op, value } = term
  if (op === "set" || op === "unset") return
  if (value === undefined) {
    problems.push({ field: "filters", message: `${label} needs a value.` })
    return
  }
  const scalars = Array.isArray(value) ? value : [value]
  for (const scalar of scalars) {
    if (typeof scalar === "string" && utf8Size(scalar) > MAX_FILTER_STRING_BYTES) {
      problems.push({
        field: "filters",
        message: `${label}: strings are limited to ${MAX_FILTER_STRING_BYTES} UTF-8 bytes.`,
      })
    }
    if (typeof scalar === "number" && !Number.isFinite(scalar)) {
      problems.push({ field: "filters", message: `${label}: numbers must be finite.` })
    }
  }
  if (op === "in") {
    if (!Array.isArray(value) || value.length === 0 || value.length > MAX_IN_VALUES) {
      problems.push({
        field: "filters",
        message: `${label}: "in" takes 1 to ${MAX_IN_VALUES} values.`,
      })
    } else if (new Set(value.map((scalar) => typeof scalar)).size > 1) {
      problems.push({ field: "filters", message: `${label}: "in" values must share one type.` })
    }
    return
  }
  if (Array.isArray(value)) {
    problems.push({ field: "filters", message: `${label}: "${op}" takes a single value.` })
  } else if (op === "contains" && typeof value !== "string") {
    problems.push({ field: "filters", message: `${label}: "contains" needs text.` })
  } else if ((op === "gt" || op === "lt") && typeof value !== "number") {
    problems.push({ field: "filters", message: `${label}: "${op}" needs a number.` })
  }
}

const filterBytes = (groups: readonly FilterGroup[]) =>
  groups.reduce((total, group) => total + utf8Size(JSON.stringify(filterGroupToJson(group))), 0)

/** The filter bounds alone, reused by editors of filters outside a metric query. */
export function validateFilterGroups(groups: readonly FilterGroup[]): BoundsProblem[] {
  const problems: BoundsProblem[] = []
  if (groups.length > MAX_FILTER_GROUPS) {
    problems.push({
      field: "filters",
      message: `At most ${MAX_FILTER_GROUPS} filter groups are supported.`,
    })
  }
  for (const group of groups) {
    if (group.terms.length === 0 || group.terms.length > MAX_OR_TERMS) {
      problems.push({
        field: "filters",
        message: `A filter group has 1 to ${MAX_OR_TERMS} alternatives.`,
      })
    }
    for (const term of group.terms) {
      checkDimension(term, problems)
      checkOperand(term, problems)
    }
  }
  if (filterBytes(groups) > MAX_FILTER_JSON_BYTES) {
    problems.push({
      field: "filters",
      message: `Filters are limited to ${MAX_FILTER_JSON_BYTES} bytes of JSON in total.`,
    })
  }
  return problems
}

function checkRange(query: MetricQuery, today: CalendarDate, problems: BoundsProblem[]) {
  const days = query.to.compare(query.from)
  if (days <= 0) {
    problems.push({ field: "range", message: "The end date must be after the start date." })
  } else if (days > MAX_RANGE_DAYS) {
    problems.push({ field: "range", message: `A range is at most ${MAX_RANGE_DAYS} days.` })
  }
  if (ROUTE_CAPABILITIES[query.route].closedDay && query.to.compare(today) > 0) {
    problems.push({
      field: "range",
      message: "This metric observes complete UTC days: end the range no later than today.",
    })
  }
}

function checkGrain(query: MetricQuery, problems: BoundsProblem[]) {
  const { grains } = ROUTE_CAPABILITIES[query.route]
  if (!query.timeGrain) return
  if (isWholeRange(query.timeGrain)) {
    if (!acceptsWholeRange(query)) {
      problems.push({ field: "timeGrain", message: "This metric cannot total the whole range." })
    }
    return
  }
  if (grains.length === 0) {
    problems.push({ field: "timeGrain", message: "This metric takes no time grain." })
  } else if (!grains.includes(query.timeGrain)) {
    problems.push({
      field: "timeGrain",
      message: `This metric supports the grains ${grains.join(", ")}.`,
    })
  }
  if (
    query.route === "users" &&
    (query.window === "rolling7" || query.window === "rolling30") &&
    query.timeGrain !== "day"
  ) {
    problems.push({ field: "timeGrain", message: "Rolling active users require the day grain." })
  }
  if (query.route === "custom" && query.aggregation === "ratio") {
    problems.push({ field: "timeGrain", message: "Ratios are unbucketed; omit the time grain." })
  }
}

const hasNamespace = (dimension: string, prefix: string) => dimension.startsWith(`${prefix}:`)

function checkGroupBy(query: MetricQuery, problems: BoundsProblem[]) {
  const groupBy: readonly string[] = query.groupBy ?? []
  if (groupBy.length === 0) return
  if (!ROUTE_CAPABILITIES[query.route].groupBy) {
    problems.push({ field: "groupBy", message: "This metric cannot be grouped." })
    return
  }
  if (groupBy.length > 2 || new Set(groupBy).size !== groupBy.length) {
    problems.push({ field: "groupBy", message: "Group by one or two distinct dimensions." })
  }
  for (const dimension of groupBy) {
    if (!isDimension(dimension)) {
      problems.push({ field: "groupBy", message: `Unknown dimension "${dimension}".` })
    } else if (
      (query.route === "conversion" || query.route === "sessions") &&
      hasNamespace(dimension, "prop")
    ) {
      problems.push({
        field: "groupBy",
        message: "This metric cannot be grouped by an event property.",
      })
    } else if (
      (query.route === "experiments" || query.route === "experiments/conversion") &&
      !hasNamespace(dimension, "user") &&
      !hasNamespace(dimension, "cohort")
    ) {
      problems.push({
        field: "groupBy",
        message: "Experiments are grouped by user traits or cohorts only.",
      })
    }
  }
}

function checkFunnel(options: FunnelOptions, problems: BoundsProblem[]) {
  const steps = options.steps
  if (steps.length === 0 || steps.length > MAX_FUNNEL_STEPS) {
    problems.push({ field: "steps", message: `A funnel has 1 to ${MAX_FUNNEL_STEPS} steps.` })
  }
  if (steps.some((step) => step.trim().length === 0)) {
    problems.push({ field: "steps", message: "Funnel steps cannot be blank." })
  }
  if (
    options.window !== undefined &&
    (options.window < 1 || options.window > MAX_FUNNEL_WINDOW_SECONDS)
  ) {
    problems.push({
      field: "window",
      message: `The funnel window is 1 to ${MAX_FUNNEL_WINDOW_SECONDS} seconds (90 days).`,
    })
  }
  const exclude = options.exclude ?? []
  if (new Set(exclude).size > MAX_FUNNEL_EXCLUSIONS) {
    problems.push({
      field: "exclude",
      message: `A funnel excludes at most ${MAX_FUNNEL_EXCLUSIONS} events.`,
    })
  }
  if (exclude.some((name) => steps.includes(name))) {
    problems.push({ field: "exclude", message: "An excluded event cannot also be a step." })
  }
}

const EXPERIMENT_NAME = /^[a-z0-9_.:-]{1,128}$/

function checkExperiment(
  experiment: string | undefined,
  required: boolean,
  problems: BoundsProblem[],
) {
  if (!experiment) {
    if (required) problems.push({ field: "experiment", message: "Choose an experiment." })
  } else if (!EXPERIMENT_NAME.test(experiment)) {
    problems.push({
      field: "experiment",
      message: "An experiment name is 1 to 128 of a-z, 0-9, and _ . : -",
    })
  }
}

/** Removing rows could hide an interruption, so a strict funnel takes no event filters. */
function checkStrictFilters(query: MetricQuery & FunnelOptions, problems: BoundsProblem[]) {
  if (query.mode !== "strict") return
  const eventFilter = query.filters.some((group) =>
    group.terms.some((term) => !term.dimension.startsWith("user:") && term.dimension !== "cohort"),
  )
  if (eventFilter) {
    problems.push({
      field: "filters",
      message:
        "Strict funnels accept only user-trait and cohort filters; kansoku rejects event filters so that interruptions stay visible.",
    })
  }
}

const PERIOD_UNITS: Record<RetentionPeriod, string> = {
  day: "days",
  week: "weeks",
  month: "months",
}

/**
 * Saved-cohort membership, traits, user IDs and visits select people or sessions, not one side's
 * events, so kansoku rejects them in a side filter (`invalid_retention_filter`).
 */
function isPersonTerm(term: FilterTerm): boolean {
  return (
    term.dimension === "cohort" ||
    term.dimension === "user_id" ||
    hasNamespace(term.dimension, "cohort") ||
    hasNamespace(term.dimension, "user") ||
    hasNamespace(term.dimension, "org") ||
    hasNamespace(term.dimension, "session")
  )
}

function checkRetention(
  query: Extract<MetricQuery, { route: "retention" }>,
  problems: BoundsProblem[],
) {
  const period = query.period ?? "day"
  const days = query.days ?? []
  const largest = Math.min(MAX_RETENTION_DAY, MAX_RETENTION_PERIOD_OFFSET[period])
  if (new Set(days).size > MAX_RETENTION_OFFSETS) {
    problems.push({
      field: "days",
      message: `Retention takes at most ${MAX_RETENTION_OFFSETS} distinct offsets.`,
    })
  }
  if (days.some((day) => !Number.isInteger(day) || day < 1 || day > largest)) {
    problems.push({
      field: "days",
      message:
        period === "day"
          ? `Retention offsets are between 1 and ${largest}.`
          : `Retention offsets are between 1 and ${largest} ${PERIOD_UNITS[period]}.`,
    })
  }
  if (periodStart(query.from, period).compare(query.from) !== 0) {
    problems.push({
      field: "range",
      message:
        period === "week"
          ? "Weekly cohorts start on a Monday."
          : "Monthly cohorts start on the 1st.",
    })
  }
  for (const [field, groups] of [
    ["startFilters", query.startFilters],
    ["returnFilters", query.returnFilters],
  ] as const) {
    if (!groups || groups.length === 0) continue
    for (const problem of validateFilterGroups(groups)) problems.push({ ...problem, field })
    if (groups.some((group) => group.terms.some(isPersonTerm))) {
      problems.push({ field, message: "Choose cohorts and traits under Filters on both events." })
    }
  }
  // The shared and side filters spend one budget of groups and bytes between them.
  const sides = [...(query.startFilters ?? []), ...(query.returnFilters ?? [])]
  if (sides.length > 0) {
    const all = [...query.filters, ...sides]
    if (all.length > MAX_FILTER_GROUPS) {
      problems.push({
        field: "filters",
        message: `At most ${MAX_FILTER_GROUPS} filter groups are supported across both events.`,
      })
    }
    if (filterBytes(all) > MAX_FILTER_JSON_BYTES) {
      problems.push({
        field: "filters",
        message: `Filters on both events are limited to ${MAX_FILTER_JSON_BYTES} bytes of JSON in total.`,
      })
    }
  }
}

function checkRouteOptions(query: MetricQuery, problems: BoundsProblem[]) {
  switch (query.route) {
    case "funnel":
      checkFunnel(query, problems)
      checkStrictFilters(query, problems)
      return
    case "experiments":
      checkExperiment(query.experiment, false, problems)
      return
    case "experiments/funnel":
      checkFunnel(query, problems)
      checkStrictFilters(query, problems)
      checkExperiment(query.experiment, true, problems)
      return
    case "experiments/conversion":
      checkExperiment(query.experiment, true, problems)
      if (!query.event) problems.push({ field: "event", message: "Choose a conversion event." })
      return
    case "retention": {
      checkRetention(query, problems)
      return
    }
    case "paths":
      checkPaths(query, problems)
      return
    case "custom":
      checkCustom(query, problems)
      return
    case "acquisition":
      checkConversionEvents(query, problems)
      return
    case "sessions":
      checkContainsEvent(query, problems)
      return
    default:
  }
}

/** kansoku's `invalid_contains_event` rules: the limit counts raw names, duplicates included. */
function checkContainsEvent(
  query: Extract<MetricQuery, { route: "sessions" }>,
  problems: BoundsProblem[],
) {
  const events = query.containsEvent ?? []
  if (events.length > MAX_CONTAINS_EVENTS) {
    problems.push({
      field: "containsEvent",
      message: `Select sessions by at most ${MAX_CONTAINS_EVENTS} event names.`,
    })
  }
  const invalid = events.find((event) => !CONVERSION_EVENT_NAME.test(event.trim()))
  if (invalid !== undefined) {
    problems.push({
      field: "containsEvent",
      message: `"${invalid}" is not an event name: lowercase letters, digits, _ . : or -, at most 128.`,
    })
  }
}

/** kansoku's `invalid_conversion_events` rules, so a bad list never leaves the browser. */
function checkConversionEvents(
  query: Extract<MetricQuery, { route: "acquisition" }>,
  problems: BoundsProblem[],
) {
  const events = query.conversionEvents ?? []
  if (!isConversionMeasure(query.measure)) {
    if (events.length > 0) {
      problems.push({
        field: "conversionEvents",
        message: "Conversion events apply only to converted users and conversion rate.",
      })
    }
    return
  }
  if (events.length === 0 || events.length > MAX_CONVERSION_EVENTS) {
    problems.push({
      field: "conversionEvents",
      message: `Choose 1 to ${MAX_CONVERSION_EVENTS} conversion events.`,
    })
  }
  const invalid = events.find((event) => !CONVERSION_EVENT_NAME.test(event.trim()))
  if (invalid !== undefined) {
    problems.push({
      field: "conversionEvents",
      message: `"${invalid}" is not an event name: lowercase letters, digits, _ . : or -, at most 128.`,
    })
  }
}

function checkPaths(query: Extract<MetricQuery, { route: "paths" }>, problems: BoundsProblem[]) {
  if (query.start && query.end) {
    problems.push({ field: "start", message: "Choose a start or an end, not both." })
  }
  if ((query.by ?? "event") === "event" && !query.start && !query.end) {
    problems.push({ field: "start", message: "Event paths need a start or an end event." })
  }
  if (query.by === "route") {
    for (const anchor of [query.start, query.end]) {
      if (anchor !== undefined && !anchor.startsWith("/")) {
        problems.push({ field: "start", message: "Page-flow anchors begin with /." })
      }
    }
  }
  if (query.steps !== undefined && (query.steps < 1 || query.steps > MAX_PATH_STEPS)) {
    problems.push({ field: "steps", message: `Paths have 1 to ${MAX_PATH_STEPS} steps.` })
  }
  if (query.top !== undefined && (query.top < 1 || query.top > MAX_PATH_TOP)) {
    problems.push({ field: "top", message: `Paths keep the top 1 to ${MAX_PATH_TOP} per step.` })
  }
  if (
    query.window !== undefined &&
    (query.window < 1 || query.window > MAX_FUNNEL_WINDOW_SECONDS)
  ) {
    problems.push({
      field: "window",
      message: `The path window is 1 to ${MAX_FUNNEL_WINDOW_SECONDS} seconds (90 days).`,
    })
  }
  if ((query.events?.length ?? 0) > MAX_PATH_EVENTS) {
    problems.push({ field: "events", message: `At most ${MAX_PATH_EVENTS} events are allowed.` })
  }
  if ((query.exclude?.length ?? 0) > MAX_PATH_EVENTS) {
    problems.push({ field: "exclude", message: `At most ${MAX_PATH_EVENTS} events are excluded.` })
  }
}

function isQuantile(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value) && value > 0 && value < 1
}

function checkCustom(query: Extract<MetricQuery, { route: "custom" }>, problems: BoundsProblem[]) {
  if (query.metric) {
    if (
      query.events ||
      query.aggregation ||
      query.property ||
      query.quantile !== undefined ||
      query.denominatorEvents
    ) {
      problems.push({
        field: "metric",
        message: "A saved metric cannot be combined with ad-hoc parameters.",
      })
    }
    return
  }
  const events = query.events ?? []
  if (events.length === 0 || events.length > MAX_CUSTOM_EVENTS) {
    problems.push({ field: "events", message: `Choose 1 to ${MAX_CUSTOM_EVENTS} events.` })
  }
  if (!query.aggregation) {
    problems.push({ field: "aggregation", message: "Choose an aggregation." })
  }
  if ((query.aggregation === "sum" || query.aggregation === "average") && !query.property) {
    problems.push({ field: "property", message: "Sum and average need a numeric property." })
  }
  if (query.aggregation === "percentile") {
    if (!query.property) {
      problems.push({ field: "property", message: "A percentile needs a numeric property." })
    }
    if (!isQuantile(query.quantile)) {
      problems.push({
        field: "quantile",
        message: "Choose a quantile between 0 and 1, for example 0.75 for p75.",
      })
    }
  } else if (query.quantile !== undefined) {
    problems.push({ field: "quantile", message: "Only a percentile takes a quantile." })
  }
  if (query.denominatorAggregation === "percentile") {
    problems.push({
      field: "denominatorAggregation",
      message: "A ratio's sides cannot be percentiles.",
    })
  }
}

/**
 * Pre-flight checks of every public bound, so the UI can explain a limit before kansoku rejects
 * the request. kansoku stays the authority: its problem document is still rendered verbatim.
 */
function checkUserFilter(query: MetricQuery, problems: BoundsProblem[]) {
  const named = query.filters.some((group) =>
    group.terms.some((term) => term.dimension === USER_ID_DIMENSION),
  )
  if (named && !acceptsUserFilter(query.route)) {
    problems.push({
      field: "filters",
      message:
        "This metric cannot be narrowed to particular users; kansoku accepts a user ID filter on events, page views, users, sessions, acquisition, revenue, feature adoption and custom metrics.",
    })
  }
}

export function validateBounds(query: MetricQuery, today: CalendarDate): BoundsResult {
  const problems: BoundsProblem[] = [...validateFilterGroups(query.filters)]
  checkUserFilter(query, problems)
  checkRange(query, today, problems)
  checkGrain(query, problems)
  checkGroupBy(query, problems)
  checkRouteOptions(query, problems)
  return problems.length === 0 ? { ok: true } : { ok: false, problems }
}
