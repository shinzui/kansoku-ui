import {
  CONVERSION_EVENT_NAME,
  MAX_CONTAINS_EVENTS,
  MAX_CONVERSION_EVENTS,
  WHOLE_RANGE,
} from "@kansoku-ui/api"

import { badRequest } from "../problems"
import { enumParam, type ParsedQuery, seedWithout } from "../query"
import { between, rng } from "../seed"
import {
  type Answer,
  assertWithinPoints,
  bucketsOf,
  DIAGNOSTIC_EVENTS,
  diagnosticShare,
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

type SessionMeasure = "count" | "bounce_rate" | "average_duration_seconds"

function sessionPoints(query: ParsedQuery, measure: SessionMeasure): Point[] {
  if (measure === "count") return seriesPoints(query, { level: level(query, 100, 600) })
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
  return points.map((point) => ({ ...point, value: round4(point.value) }))
}

/** kansoku's `containsEvent` rules: one scalar of 1 to 20 raw names, or null when absent. */
function containedEventsOf(query: ParsedQuery): string[] | null {
  const given = query.params.getAll("containsEvent")
  if (given.length === 0) return null
  if (given.length > 1) throw badRequest("invalid_query_parameter", "containsEvent is repeated")
  const names = (given[0] as string).split(",").map((name) => name.trim())
  if (names.length > MAX_CONTAINS_EVENTS) {
    throw badRequest("invalid_contains_event", `at most ${MAX_CONTAINS_EVENTS} events`)
  }
  const invalid = names.find((name) => !CONVERSION_EVENT_NAME.test(name))
  if (invalid !== undefined) {
    throw badRequest("invalid_contains_event", `invalid event name "${invalid}"`)
  }
  return names
}

/**
 * How many sessions contain any of `names`: a seeded share of the query's sessions without the
 * selection, so a selected bucket never exceeds the same bucket of all sessions. Diagnostic names
 * are rare and absent before capture began. The whole range is the sum of its days.
 */
function selectedSessionCounts(query: ParsedQuery, names: readonly string[]): Point[] {
  const grouped = query.groupBy.length > 0
  if (query.timeGrain === WHOLE_RANGE) {
    const totals = new Map<string, Point>()
    for (const point of selectedSessionCounts({ ...query, timeGrain: "day" }, names)) {
      const key = JSON.stringify(point.group)
      const total = totals.get(key) ?? { bucket: null, group: point.group, value: 0 }
      total.value += point.value
      totals.set(key, total)
    }
    return [...totals.values()]
  }
  const seed = seedWithout(query, ["containsEvent"])
  const diagnostic = names.every((name) => DIAGNOSTIC_EVENTS.includes(name))
  const selection = names.toSorted().join(",")
  const share = diagnostic
    ? between(0.01, 0.03, seed, "contains", selection)
    : between(0.05, 0.4, seed, "contains", selection)
  const grain = query.timeGrain ?? "day"
  return sessionPoints({ ...query, seed }, "count").flatMap((point) => {
    const bucket = point.bucket ?? ""
    const present = diagnostic ? diagnosticShare(bucket, grain) : 1
    const noise = between(0.6, 1.4, seed, "contains-noise", bucket, JSON.stringify(point.group))
    const value = Math.round(point.value * share * noise * present)
    // kansoku has no row for a group without sessions; an ungrouped bucket reads zero.
    return grouped && value === 0 ? [] : [{ ...point, value }]
  })
}

/** Every measure over the selected sessions; a bucket with none reads zero or has no row. */
function selectedSessionPoints(
  query: ParsedQuery,
  measure: SessionMeasure,
  names: readonly string[],
): Point[] {
  const counts = selectedSessionCounts(query, names)
  if (measure === "count") return counts
  const keyOf = (point: Point) => `${point.bucket ?? ""}|${JSON.stringify(point.group)}`
  const selected = new Map(counts.map((point) => [keyOf(point), point.value]))
  const grouped = query.groupBy.length > 0
  return sessionPoints(query, measure).flatMap((point) => {
    if (selected.get(keyOf(point))) return [point]
    return grouped ? [] : [{ ...point, value: 0 }]
  })
}

export function sessions(query: ParsedQuery): Answer {
  const measure = enumParam(
    query,
    "measure",
    ["count", "bounce_rate", "average_duration_seconds"],
    "count",
  )
  const names = containedEventsOf(query)
  return {
    metric: "sessions",
    points: names ? selectedSessionPoints(query, measure, names) : sessionPoints(query, measure),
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
