import { type CustomDefinition, isRatioDefinition } from "@kansoku-ui/api"

import { badRequest, Problem } from "../problems"
import type { ParsedQuery } from "../query"
import { between } from "../seed"
import { type Answer, type Group, groupsOf, perGroupValue, round4, seriesPoints } from "./shared"

const AGGREGATIONS = new Set(["count", "unique_count", "sum", "average", "ratio"])

function invalid(detail: string) {
  return badRequest("invalid_metric", detail)
}

function shapedSeries(
  query: ParsedQuery,
  name: string,
  aggregation: string,
  groups: readonly Group[],
): Answer {
  const points =
    aggregation === "average"
      ? seriesPoints(
          query,
          {
            level: 1,
            integer: false,
            shape: (index) => between(1, 100, query.seed, "average", index),
            wholeRange: "mean",
          },
          groups,
        )
      : seriesPoints(
          query,
          {
            level: between(200, 4000, query.seed, "custom") * query.cohortScale,
            integer: aggregation !== "sum",
            wholeRange: aggregation === "unique_count" ? "distinct" : "sum",
          },
          groups,
        )
  return { metric: name, points }
}

function ratio(query: ParsedQuery, name: string): Answer {
  const points = perGroupValue(query, (_, index) =>
    round4(between(0.05, 0.95, query.seed, "ratio", index)),
  )
  return { metric: name, points }
}

function fromDefinition(query: ParsedQuery, name: string, definition: CustomDefinition): Answer {
  if (isRatioDefinition(definition)) return ratio(query, name)
  const groupBy = query.groupBy.length > 0 ? query.groupBy : definition.groupBy
  const grain = query.params.has("timeGrain") ? query.timeGrain : (definition.timeGrain ?? "day")
  return shapedSeries(
    { ...query, timeGrain: grain },
    name,
    definition.aggregation,
    groupsOf(query, groupBy),
  )
}

export function custom(
  query: ParsedQuery,
  findDefinition: (name: string) => CustomDefinition | undefined,
): Answer {
  const metric = query.params.get("metric")
  const events = query.params.get("events")
  const aggregation = query.params.get("aggregation")
  const property = query.params.get("property")
  const denominatorEvents = query.params.get("denominatorEvents")
  const denominatorAggregation = query.params.get("denominatorAggregation")

  if (metric !== null) {
    if ([events, aggregation, property, denominatorEvents].some((value) => value !== null)) {
      throw invalid("metric cannot be combined with ad-hoc definition parameters")
    }
    const definition = findDefinition(metric)
    if (!definition) throw new Problem(404, "metric_not_found", `no saved metric named ${metric}`)
    return fromDefinition(query, metric, definition)
  }
  if (events === null || aggregation === null) {
    throw invalid("an ad-hoc metric requires events and aggregation")
  }
  if (!AGGREGATIONS.has(aggregation)) throw invalid(`unknown aggregation ${aggregation}`)
  if ((aggregation === "sum" || aggregation === "average") && property === null) {
    throw invalid(`${aggregation} requires a numeric property`)
  }
  if (aggregation === "ratio" && denominatorEvents === null) {
    throw invalid("a ratio requires denominatorEvents")
  }
  if (denominatorAggregation !== null && !AGGREGATIONS.has(denominatorAggregation)) {
    throw invalid(`unknown aggregation ${denominatorAggregation}`)
  }
  if (denominatorEvents !== null) {
    if (query.params.has("timeGrain")) throw invalid("ratios are unbucketed; omit timeGrain")
    if (query.groupBy.some((name) => name.startsWith("prop:"))) {
      throw invalid("ratios reject event-property grouping")
    }
    return ratio(query, "custom")
  }
  return shapedSeries(query, "custom", aggregation, groupsOf(query))
}
