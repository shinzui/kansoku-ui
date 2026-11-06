import { CONVERSION_EVENT_NAME, MAX_CONVERSION_EVENTS, WHOLE_RANGE } from "@kansoku-ui/api"

import { badRequest } from "../problems"
import { enumParam, type ParsedQuery, seedWithout } from "../query"
import { between, rng } from "../seed"
import {
  type Answer,
  assertWithinPoints,
  bucketsOf,
  groupsOf,
  perGroupValue,
  type Point,
  round4,
  seriesPoints,
} from "./shared"

const level = (query: ParsedQuery, low = 300, high = 1800) =>
  between(low, high, query.seed, "level") * query.cohortScale

export function events(query: ParsedQuery): Answer {
  return { metric: "events", points: seriesPoints(query, { level: level(query) }) }
}

export function pageViews(query: ParsedQuery): Answer {
  return { metric: "page_views", points: seriesPoints(query, { level: level(query) }) }
}

export function revenue(query: ParsedQuery): Answer {
  const base = level(query, 500, 4000)
  const points = seriesPoints(query, { level: base, integer: false }).map((point, index) =>
    rng(query.seed, "spike", index) < 0.04
      ? { ...point, value: Math.round(point.value * 300) / 100 }
      : point,
  )
  return { metric: "revenue", points }
}

export function organizations(query: ParsedQuery): Answer {
  return { metric: "organizations", points: seriesPoints(query, { level: level(query, 10, 60) }) }
}

export function users(query: ParsedQuery): Answer {
  const window = enumParam(query, "window", ["calendar", "rolling7", "rolling30"], "calendar")
  const factor = window === "rolling7" ? 4 : window === "rolling30" ? 12 : 1
  if (window !== "calendar" && query.timeGrain === WHOLE_RANGE) {
    throw badRequest("invalid_query_parameter", "timeGrain=none requires window=calendar")
  }
  return {
    metric: "users",
    points: seriesPoints(query, { level: level(query, 30, 180) * factor, wholeRange: "distinct" }),
  }
}

export function sessions(query: ParsedQuery): Answer {
  const measure = enumParam(
    query,
    "measure",
    ["count", "bounce_rate", "average_duration_seconds"],
    "count",
  )
  if (measure === "count") {
    return { metric: "sessions", points: seriesPoints(query, { level: level(query, 100, 600) }) }
  }
  const [low, high] = measure === "bounce_rate" ? [0.2, 0.6] : [40, 400]
  const points = seriesPoints(query, {
    level: 1,
    integer: false,
    wholeRange: "mean",
    // Groups differ, or a chart comparing them would have nothing to show; an ungrouped answer
    // has one group, whose values stay exactly what they were.
    shape: (index, _bucket, groupIndex) =>
      Math.min(
        high as number,
        between(low as number, high as number, query.seed, "measure", index) *
          (query.groupBy.length > 0
            ? between(0.7, 1.3, query.seed, "measure-group", groupIndex)
            : 1),
      ),
  })
  return {
    metric: "sessions",
    points: points.map((point) => ({ ...point, value: round4(point.value) })),
  }
}

const CONVERSION_MEASURES = new Set(["converted_users", "conversion_rate"])

/** kansoku's `conversionEvents` rules (IR-5): required exactly for the conversion measures. */
function conversionEventsOf(query: ParsedQuery, measure: string): string[] | null {
  const text = query.params.get("conversionEvents")
  const converting = CONVERSION_MEASURES.has(measure)
  if (!converting) {
    if (text !== null) {
      throw badRequest("invalid_conversion_events", `${measure} takes no conversionEvents`)
    }
    return null
  }
  if (text === null) {
    throw badRequest("invalid_conversion_events", `${measure} requires conversionEvents`)
  }
  const names = text.split(",")
  if (names.length > MAX_CONVERSION_EVENTS) {
    throw badRequest("invalid_conversion_events", `at most ${MAX_CONVERSION_EVENTS} events`)
  }
  for (const name of names) {
    if (!CONVERSION_EVENT_NAME.test(name.trim())) {
      throw badRequest("invalid_conversion_events", `invalid event name "${name}"`)
    }
  }
  return [...new Set(names.map((name) => name.trim()))].toSorted()
}

/**
 * People attributed to their first selected visit, and the share of them who converted: both
 * conversion measures start from the same people (seeded without `measure`), so converted users
 * divided by the population is exactly the rate the other measure answers.
 */
function conversions(
  query: ParsedQuery,
  measure: string,
  events: readonly string[],
  groupBy: readonly string[],
): Answer {
  const base = seedWithout(query, ["measure", "conversionEvents"])
  const people = seriesPoints(
    { ...query, seed: base },
    { level: between(100, 800, base, "level") * query.cohortScale * 0.7, wholeRange: "distinct" },
    groupsOf(query, groupBy),
  )
  const salt = events.join(",")
  const points = people.map((point) => {
    const rate = between(0.02, 0.3, base, "conversion", salt, JSON.stringify(point.group))
    const converted = Math.round(point.value * rate)
    const value =
      measure === "converted_users"
        ? converted
        : point.value === 0
          ? 0
          : round4(converted / point.value)
    return { ...point, value }
  })
  return { metric: "acquisition", points }
}

export function acquisition(query: ParsedQuery): Answer {
  const measure = enumParam(
    query,
    "measure",
    ["sessions", "users", "converted_users", "conversion_rate"],
    "sessions",
  )
  const groupBy = query.groupBy.length > 0 ? query.groupBy : ["channel"]
  const events = conversionEventsOf(query, measure)
  if (events) return conversions(query, measure, events, groupBy)
  const scale = measure === "users" ? 0.7 : 1
  const points = seriesPoints(
    query,
    { level: level(query, 100, 800) * scale, wholeRange: measure === "users" ? "distinct" : "sum" },
    groupsOf(query, groupBy),
  )
  return { metric: "acquisition", points }
}

export function featureAdoption(query: ParsedQuery): Answer {
  const groupBy = query.groupBy.length > 0 ? query.groupBy : ["prop:feature"]
  const points = seriesPoints(query, { level: level(query, 40, 240) }, groupsOf(query, groupBy))
  return { metric: "feature_adoption", points }
}

export function stickiness(query: ParsedQuery): Answer {
  const groups = groupsOf(query)
  const buckets = bucketsOf(query.from, query.to, "day")
  assertWithinPoints(buckets.length * groups.length * 3)
  const base = level(query, 50, 300)
  const points: Point[] = []
  for (const [bucketIndex, bucket] of buckets.entries()) {
    for (const [groupIndex, group] of groups.entries()) {
      const daily = Math.round(
        base * (0.7 + 0.6 * rng(query.seed, "daily", bucketIndex, groupIndex)),
      )
      const rolling = Math.round(daily * (3 + 2 * rng(query.seed, "rolling", groupIndex)))
      points.push(
        { bucket, group: { ...group, measure: "daily_active" }, value: daily },
        { bucket, group: { ...group, measure: "rolling30_active" }, value: rolling },
        { bucket, group: { ...group, measure: "ratio" }, value: round4(daily / rolling) },
      )
    }
  }
  return { metric: "stickiness", points }
}

export function lifecycle(query: ParsedQuery): Answer {
  const groups = groupsOf(query)
  const buckets = bucketsOf(query.from, query.to, "day")
  assertWithinPoints(buckets.length * groups.length * 4)
  const base = level(query, 50, 300)
  const points: Point[] = []
  for (const [bucketIndex, bucket] of buckets.entries()) {
    for (const [groupIndex, group] of groups.entries()) {
      const draw = (status: string, share: number) =>
        Math.round(base * share * (0.8 + 0.4 * rng(query.seed, status, bucketIndex, groupIndex)))
      for (const [status, value] of [
        ["new", draw("new", 0.2)],
        ["returning", draw("returning", 0.6)],
        ["resurrecting", draw("resurrecting", 0.1)],
        ["dormant", draw("dormant", 0.25)],
      ] as const) {
        points.push({ bucket, group: { ...group, status }, value })
      }
    }
  }
  return { metric: "lifecycle", points }
}

export function conversion(query: ParsedQuery): Answer {
  const points = perGroupValue(query, (_, index) =>
    round4(between(0.1, 0.4, query.seed, "conversion", index)),
  )
  return { metric: "conversion", points }
}
