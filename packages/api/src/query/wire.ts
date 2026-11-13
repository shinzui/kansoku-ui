import { isWholeRange } from "../wire/definition"
import { type FilterGroup, filterGroupToJson } from "./filters"
import type { MetricQuery } from "./model"
import { acceptsWholeRange, ROUTE_CAPABILITIES } from "./model"

function setText(params: URLSearchParams, key: string, value: string | undefined) {
  if (value !== undefined) params.set(key, value)
}

function setNumber(params: URLSearchParams, key: string, value: number | undefined) {
  if (value !== undefined) params.set(key, String(value))
}

function setList(params: URLSearchParams, key: string, value: readonly (string | number)[] = []) {
  if (value.length > 0) params.set(key, value.join(","))
}

/** Each group is its own repeated parameter, ANDed by kansoku. */
function appendFilters(
  params: URLSearchParams,
  key: string,
  groups: readonly FilterGroup[] | undefined,
) {
  for (const group of groups ?? []) params.append(key, JSON.stringify(filterGroupToJson(group)))
}

function setTrue(params: URLSearchParams, key: string, value: boolean | undefined) {
  if (value === true) params.set(key, "true")
}

function appendFunnelOptions(
  params: URLSearchParams,
  query: Extract<MetricQuery, { route: "funnel" | "experiments/funnel" }>,
) {
  setList(params, "steps", query.steps)
  setNumber(params, "window", query.window)
  setText(params, "mode", query.mode)
  setText(params, "counting", query.counting)
  setText(params, "attribution", query.attribution)
  setText(params, "measure", query.measure)
  // The one option that repeats: only `filter` and the funnel `exclude` may (paths' is a CSV).
  for (const name of query.exclude ?? []) params.append("exclude", name)
}

function appendRouteOptions(params: URLSearchParams, query: MetricQuery) {
  switch (query.route) {
    case "events":
    case "revenue":
      return
    case "page-views":
    case "stickiness":
    case "lifecycle":
      setTrue(params, "includeBots", query.includeBots)
      return
    case "acquisition":
      setText(params, "measure", query.measure)
      setList(params, "conversionEvents", query.conversionEvents)
      setTrue(params, "includeBots", query.includeBots)
      return
    case "sessions":
      setText(params, "measure", query.measure)
      setList(params, "containsEvent", query.containsEvent)
      setTrue(params, "includeBots", query.includeBots)
      return
    case "users":
      setText(params, "window", query.window)
      setTrue(params, "includeBots", query.includeBots)
      setText(params, "aggregate", query.aggregate)
      setText(params, "attribution", query.attribution)
      return
    case "feature-adoption":
    case "conversion":
    case "organizations":
      setText(params, "aggregate", query.aggregate)
      setText(params, "attribution", query.attribution)
      return
    case "retention":
      setList(params, "days", query.days)
      // `period=day` is never sent, so a kansoku without IR-20 answers every daily question.
      if (query.period !== undefined && query.period !== "day") params.set("period", query.period)
      setText(params, "startEvent", query.startEvent)
      setText(params, "returnEvent", query.returnEvent)
      appendFilters(params, "startFilter", query.startFilters)
      appendFilters(params, "returnFilter", query.returnFilters)
      setText(params, "mode", query.mode)
      setText(params, "cohort", query.cohort)
      setTrue(params, "includeBots", query.includeBots)
      setText(params, "aggregate", query.aggregate)
      setText(params, "attribution", query.attribution)
      return
    case "funnel":
      appendFunnelOptions(params, query)
      setText(params, "aggregate", query.aggregate)
      return
    case "paths":
      setText(params, "start", query.start)
      setText(params, "end", query.end)
      setText(params, "by", query.by)
      setNumber(params, "steps", query.steps)
      setNumber(params, "top", query.top)
      setNumber(params, "window", query.window)
      setList(params, "events", query.events)
      setList(params, "exclude", query.exclude)
      return
    case "experiments":
      setText(params, "experiment", query.experiment)
      setText(params, "measure", query.measure)
      return
    case "experiments/conversion":
      setText(params, "experiment", query.experiment)
      setText(params, "event", query.event)
      return
    case "experiments/funnel":
      setText(params, "experiment", query.experiment)
      appendFunnelOptions(params, query)
      return
    case "custom":
      setText(params, "metric", query.metric)
      setList(params, "events", query.events)
      setText(params, "aggregation", query.aggregation)
      setText(params, "property", query.property)
      setNumber(params, "quantile", query.quantile)
      setList(params, "denominatorEvents", query.denominatorEvents)
      setText(params, "denominatorAggregation", query.denominatorAggregation)
      return
  }
}

/**
 * The URL search parameters of a query. A grain the route does not accept (a funnel has no
 * `timeGrain`) is never sent, nor are `groupBy` and filters where they do not apply.
 */
export function toWireParams(query: MetricQuery): URLSearchParams {
  const capabilities = ROUTE_CAPABILITIES[query.route]
  const params = new URLSearchParams({ from: query.from.toString(), to: query.to.toString() })
  if (isWholeRange(query.timeGrain)) {
    if (acceptsWholeRange(query)) params.set("timeGrain", query.timeGrain)
  } else if (query.timeGrain && capabilities.grains.includes(query.timeGrain)) {
    params.set("timeGrain", query.timeGrain)
  }
  if (capabilities.groupBy && query.groupBy) params.set("groupBy", query.groupBy.join(","))
  appendFilters(params, "filter", query.filters)
  appendRouteOptions(params, query)
  return params
}
