import {
  type CustomDefinition,
  isRatioDefinition,
  type TimeGrain,
  WHOLE_RANGE,
} from "@kansoku-ui/api"

import { badRequest, Problem } from "../problems"
import { type ParsedQuery, seedWithout } from "../query"
import { between } from "../seed"
import {
  type Answer,
  type Group,
  groupsOf,
  type Point,
  perGroupValue,
  round4,
  seriesPoints,
} from "./shared"

const AGGREGATIONS = new Set(["count", "unique_count", "sum", "average", "percentile", "ratio"])

function invalid(detail: string) {
  return badRequest("invalid_metric", detail)
}

/** kansoku's rule: finite and strictly between 0 and 1, with no default. */
function isQuantile(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value < 1
}

/** A quantile parameter: absent, or a number (malformed text is a decoding error, as in kansoku). */
function quantileParameter(query: ParsedQuery): number | null {
  const text = query.params.get("quantile")
  if (text === null) return null
  const value = text.trim() === "" ? Number.NaN : Number(text)
  if (Number.isNaN(value) && text.trim().toLowerCase() !== "nan") {
    throw badRequest("invalid_query_parameter", `quantile must be a number, got ${text}`)
  }
  return value
}

/**
 * A percentile's values: non-integer, seeded per bucket and group, and growing with the quantile so
 * that p50 < p75 < p95 for the same question. The whole range sits among the daily values, as a
 * real p75 would.
 */
function percentilePoints(query: ParsedQuery, quantile: number, groups: readonly Group[]) {
  // The seed without the quantile, so p50, p75 and p95 of one question share buckets and gaps.
  const seed = seedWithout(query, ["quantile"])
  const level = between(200, 3000, seed, "percentile") * (0.5 + quantile)
  return seriesPoints(
    { ...query, seed },
    {
      level,
      integer: false,
      absentWhenEmpty: true,
      shape: (index, _bucket, groupIndex) =>
        level * between(0.7, 1.3, seed, "percentile-shape", index, groupIndex),
      wholeRange: "mean",
    },
    groups,
  )
}

/** Errors are rare: a query about `client_error` alone counts a few to a few dozen a day. */
function isRareDiagnostic(query: ParsedQuery): boolean {
  const events =
    query.params
      .get("events")
      ?.split(",")
      .map((name) => name.trim()) ?? []
  return events.length > 0 && events.every((name) => name === "client_error")
}

/** The bucket a day falls in at a grain: itself, its Monday, or the first of its month. */
function bucketOfDay(day: string, grain: TimeGrain): string {
  if (grain === "month") return `${day.slice(0, 7)}-01`
  if (grain !== "week") return day
  const date = new Date(`${day}T00:00:00Z`)
  const monday = new Date(date.getTime() - ((date.getUTCDay() + 6) % 7) * 86_400_000)
  return monday.toISOString().slice(0, 10)
}

/**
 * Error counts and the people who saw them, built from one daily series whatever the grain or
 * aggregation, so that every answer agrees with every other: a week is the sum of its days, a row
 * of the whole range the sum of its buckets, and a bucket's people are a share of its errors (at
 * least one person for any error, never more people than errors).
 */
function rarePoints(query: ParsedQuery, aggregation: string, groups: readonly Group[]): Point[] {
  const seed = seedWithout(query, ["aggregation", "timeGrain"])
  const level = between(4, 40, seed, "client_error") * query.cohortScale
  if (query.timeGrain === "hour") {
    const hourly = seriesPoints({ ...query, seed }, { level, integer: true }, groups)
    return aggregation === "unique_count"
      ? hourly.map((point) => ({ ...point, value: Math.min(point.value, 1) }))
      : hourly
  }
  const daily = seriesPoints({ ...query, seed, timeGrain: "day" }, { level, integer: true }, groups)
  const grain = query.timeGrain ?? "day"
  const grouped = query.groupBy.length > 0
  const totals = new Map<string, Point>()
  for (const point of daily) {
    const bucket = grain === WHOLE_RANGE ? null : bucketOfDay(point.bucket ?? "", grain)
    const key = `${bucket ?? ""}|${JSON.stringify(point.group)}`
    const total = totals.get(key) ?? { bucket, group: point.group, value: 0 }
    total.value += point.value
    totals.set(key, total)
  }
  const people = aggregation === "unique_count"
  return [...totals.values()].flatMap((point) => {
    // kansoku has no row for a group without events; an ungrouped bucket reads zero.
    if (grouped && point.value === 0) return []
    if (!people) return [point]
    const share = between(0.3, 0.65, seed, "people", JSON.stringify(point.group))
    const value = point.value === 0 ? 0 : Math.max(1, Math.round(point.value * share))
    return [{ ...point, value }]
  })
}

function shapedSeries(
  query: ParsedQuery,
  name: string,
  aggregation: string,
  groups: readonly Group[],
  quantile?: number | null,
): Answer {
  if (aggregation === "percentile") {
    return { metric: name, points: percentilePoints(query, quantile ?? 0.75, groups) }
  }
  if (isRareDiagnostic(query) && (aggregation === "count" || aggregation === "unique_count")) {
    return { metric: name, points: rarePoints(query, aggregation, groups) }
  }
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
    definition.quantile,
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
  const quantile = quantileParameter(query)
  const denominatorEvents = query.params.get("denominatorEvents")
  const denominatorAggregation = query.params.get("denominatorAggregation")

  if (metric !== null) {
    const adHoc = [
      events,
      aggregation,
      property,
      quantile,
      denominatorEvents,
      denominatorAggregation,
    ]
    if (adHoc.some((value) => value !== null)) {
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
  if (aggregation === "ratio" || denominatorEvents !== null) {
    if (
      aggregation === "percentile" ||
      denominatorAggregation === "percentile" ||
      quantile !== null
    ) {
      throw invalid("percentile and quantile are unsupported in ratios")
    }
  }
  if (aggregation === "percentile") {
    if (property === null) throw invalid("percentile requires a numeric property")
    if (!isQuantile(quantile)) {
      throw invalid("percentile requires a finite quantile strictly between zero and one")
    }
  } else if (quantile !== null) {
    throw invalid("quantile is only supported for percentile")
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
  return shapedSeries(query, "custom", aggregation, groupsOf(query), quantile)
}
