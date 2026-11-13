import { MAX_POINTS, type TimeGrain, WHOLE_RANGE } from "@kansoku-ui/api"

import { badRequest } from "../problems"
import { fractionOf, type ParsedQuery } from "../query"
import { between, rng } from "../seed"

export interface Point {
  bucket: string | null
  group: Record<string, string | null>
  value: number
}

export interface Answer {
  metric: string
  points: Point[]
}

export type GroupValue = string | null
export type Group = Record<string, GroupValue>

const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000

const day = (date: Date) => date.toISOString().slice(0, 10)
const hour = (date: Date) => `${day(date)} ${date.toISOString().slice(11, 13)}:00:00`

function monday(date: Date): Date {
  const weekday = (date.getUTCDay() + 6) % 7
  return new Date(date.getTime() - weekday * DAY_MS)
}

/** The buckets kansoku would emit: UTC, Monday weeks and first-of-month months included. */
export function bucketsOf(from: Date, to: Date, grain: TimeGrain): string[] {
  const buckets: string[] = []
  if (grain === "hour") {
    for (let at = from.getTime(); at < to.getTime(); at += HOUR_MS) {
      buckets.push(hour(new Date(at)))
    }
    return buckets
  }
  const seen = new Set<string>()
  for (let at = from.getTime(); at < to.getTime(); at += DAY_MS) {
    const date = new Date(at)
    const bucket =
      grain === "day"
        ? day(date)
        : grain === "week"
          ? day(monday(date))
          : `${day(date).slice(0, 7)}-01`
    if (!seen.has(bucket)) {
      seen.add(bucket)
      buckets.push(bucket)
    }
  }
  return buckets
}

export function daysOf(from: Date, to: Date): string[] {
  return bucketsOf(from, to, "day")
}

const VOCABULARY: Record<string, readonly GroupValue[]> = {
  event_name: [
    "page_view",
    "session_start",
    "feature_used",
    "payment_completed",
    "user_registered",
  ],
  source: ["web", "app", "service", "worker"],
  source_service: ["storefront", "api", "billing", "worker"],
  host: ["www.example.com", "app.example.com", "docs.example.com", null],
  // More pages than a ranked table shows by default, as on a real site.
  route: [
    "/",
    "/pricing",
    "/docs",
    "/signup",
    "/blog",
    "/about",
    "/changelog",
    "/docs/install",
    "/docs/api",
    "/blog/launch",
    "/careers",
    "/contact",
  ],
  entry_page: ["/", "/pricing", "/docs", "/signup", "/blog"],
  exit_page: ["/", "/pricing", "/docs", "/signup", "/checkout"],
  organization: ["org_acme", "org_globex", "org_initech", "org_umbrella", null],
  channel: [
    "direct",
    "organic_search",
    "paid_search",
    "referral",
    "organic_social",
    "email",
    "ai_assistant",
  ],
  browser_family: ["chrome", "safari", "firefox", "edge", "unknown"],
  os_family: ["macos", "windows", "ios", "android", "linux"],
  device_class: ["desktop", "mobile", "tablet", "unknown"],
  country_code: ["US", "JP", "DE", "GB", "FR", null],
  is_bot: ["false", "true"],
  utm_source: ["google", "newsletter", "twitter", "partner", null],
  utm_medium: ["cpc", "email", "social", "referral", null],
  utm_campaign: ["launch", "spring", "retargeting", "brand", null],
  utm_content: ["hero", "footer", "sidebar", "banner", null],
  utm_term: ["analytics", "dashboard", "metrics", "events", null],
  referrer_host: ["google.com", "twitter.com", "news.ycombinator.com", "github.com", null],
  "prop:plan": ["free", "pro", "enterprise", "", null],
  "prop:feature": ["export", "share", "alerts", "dashboards"],
  // client_error v1's sanitized labels (kansoku catalog version 5).
  "prop:message": [
    "Cannot read properties of undefined",
    "Failed to fetch",
    "ResizeObserver loop limit exceeded",
    "Script error.",
    "Unexpected token '<'",
    "Load failed",
  ],
  "prop:type": ["TypeError", "ReferenceError", "SyntaxError", "UnhandledRejection", "Error"],
  "prop:handled": ["false", "true"],
  // kansoku's governed person traits (its query guide, "Current person traits").
  "user:plan": ["free", "pro", "enterprise", null],
  "user:role": ["admin", "member", "viewer", null],
  "user:country": ["US", "JP", "DE", "GB", null],
  "user:signup_source": ["organic", "referral", "paid", "partner", null],
  "user:initial_plan": ["free", "trial", "pro", null],
  "user:company_size": ["1", "12", "48", "250", "1200", null],
  "org:plan": ["team", "business", "enterprise", null],
}

const GENERIC_PROPERTY: readonly GroupValue[] = ["alpha", "beta", "gamma", "delta", "", null]
const GENERIC_TRAIT: readonly GroupValue[] = ["alpha", "beta", "gamma", null]

/**
 * The day the fake's site turned on error and web-vital capture in the browser SDK: diagnostic
 * events have no data before it, which gives every Health figure an honest empty period.
 */
export const DIAGNOSTICS_SINCE = "2026-01-01"

/** kansoku's diagnostic events (catalog version 5): `client_error` v1 and `web_vital` v1. */
export const DIAGNOSTIC_EVENTS: readonly string[] = ["client_error", "web_vital"]

/**
 * The event names a query is about: `/metrics/custom`'s `events` (and a ratio's denominator), or
 * the `eq` and `in` terms of an `event_name` filter elsewhere. Empty when it is about every event.
 */
function eventsOf(query: ParsedQuery): string[] {
  const listed = [query.params.get("events"), query.params.get("denominatorEvents")]
    .filter((text): text is string => text !== null)
    .flatMap((text) => text.split(",").map((name) => name.trim()))
  if (listed.length > 0) return listed
  return query.filters.flatMap((group) =>
    group.terms.every((term) => term.dimension === "event_name")
      ? group.terms.flatMap((term) =>
          term.op === "eq"
            ? [String(term.value)]
            : term.op === "in" && Array.isArray(term.value)
              ? term.value.map(String)
              : [],
        )
      : [],
  )
}

/** The diagnostic event names a query is about (`client_error`, `web_vital`), in its order. */
export function diagnosticEventsOf(query: ParsedQuery): string[] {
  return eventsOf(query).filter((name) => DIAGNOSTIC_EVENTS.includes(name))
}

/** Whether a query counts diagnostic events and nothing else, so it has no data before the date. */
export function isDiagnosticOnly(query: ParsedQuery): boolean {
  const events = eventsOf(query)
  return events.length > 0 && events.every((name) => DIAGNOSTIC_EVENTS.includes(name))
}

/** The share of a bucket's days on or after `DIAGNOSTICS_SINCE`: 0, 1, or between for a week. */
export function diagnosticShare(bucket: string, grain: TimeGrain): number {
  const start = bucket.slice(0, 10)
  if (grain === "hour" || grain === "day") return start >= DIAGNOSTICS_SINCE ? 1 : 0
  const first = new Date(`${start}T00:00:00Z`)
  const end =
    grain === "week"
      ? new Date(first.getTime() + 7 * DAY_MS)
      : new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 1))
  const days = daysOf(first, end)
  return days.filter((value) => value >= DIAGNOSTICS_SINCE).length / days.length
}

/** Four to six deterministic values per dimension; `""` and null stay distinct on purpose. */
export function vocabularyOf(dimension: string): readonly GroupValue[] {
  // A visit's attribute takes the values the attribute does on events.
  if (dimension.startsWith("session:")) return vocabularyOf(dimension.slice("session:".length))
  const known = VOCABULARY[dimension]
  if (known) return known
  if (dimension.startsWith("cohort:")) return ["in", "out"]
  if (dimension.startsWith("user:") || dimension.startsWith("org:")) return GENERIC_TRAIT
  return GENERIC_PROPERTY
}

function satisfies(value: GroupValue, op: string, operand: unknown): boolean {
  if (op === "set") return value !== null
  if (op === "unset") return value === null
  if (value === null) return false // Every comparison, including neq, is false for unset values.
  if (op === "eq") return value === String(operand)
  if (op === "neq") return value !== String(operand)
  if (op === "in") return Array.isArray(operand) && operand.map(String).includes(value)
  if (op === "contains") return value.includes(String(operand))
  return true
}

/** A filter on a grouped dimension narrows its values, so "add as filter" behaves as it should. */
function narrowed(dimension: string, query: ParsedQuery): readonly GroupValue[] {
  let values = vocabularyOf(dimension)
  for (const group of query.filters) {
    if (group.terms.every((term) => term.dimension === dimension)) {
      values = values.filter((value) =>
        group.terms.some((term) => satisfies(value, term.op, term.value)),
      )
    }
  }
  return values
}

/** The cartesian product of the requested dimensions' values, `[{}]` when ungrouped. */
export function groupsOf(query: ParsedQuery, groupBy: readonly string[] = query.groupBy): Group[] {
  let groups: Group[] = [{}]
  for (const dimension of groupBy) {
    groups = groups.flatMap((group) =>
      narrowed(dimension, query).map((value) => ({ ...group, [dimension]: value })),
    )
  }
  return groups
}

/** Answers the documented overflow before any point is built. */
export function assertWithinPoints(count: number): void {
  if (count > MAX_POINTS) {
    throw badRequest(
      "metric_result_too_large",
      `narrow the query range or grouping to at most ${MAX_POINTS} metric points`,
    )
  }
}

const WEEKEND_FACTOR = 0.6

/** Weekly seasonality: weekends run at sixty per cent. */
export function seasonOf(bucket: string): number {
  const weekday = new Date(`${bucket.slice(0, 10)}T00:00:00Z`).getUTCDay()
  return weekday === 0 || weekday === 6 ? WEEKEND_FACTOR : 1
}

const COHORT_GROUP_PREFIX = "cohort:"

/** A group without its cohort keys: `in` and `out` are one group, split by the cohort's fraction. */
function baseKeyOf(group: Group): string {
  return JSON.stringify(
    Object.entries(group).filter(([key]) => !key.startsWith(COHORT_GROUP_PREFIX)),
  )
}

/** What a group's cohort keys leave of it: a cohort's fraction, or its complement. */
function cohortShareOf(group: Group): number {
  let share = 1
  for (const [key, value] of Object.entries(group)) {
    if (!key.startsWith(COHORT_GROUP_PREFIX)) continue
    const fraction = fractionOf(key.slice(COHORT_GROUP_PREFIX.length))
    share *= value === "in" ? fraction : 1 - fraction
  }
  return share
}

/** Stable group shares that sum to one. */
export function sharesOf(seed: bigint, groups: readonly Group[]): number[] {
  const weights = groups.map((_, index) => 0.2 + rng(seed, "share", index))
  const total = weights.reduce((sum, weight) => sum + weight, 0)
  return weights.map((weight) => weight / total)
}

const round2 = (value: number) => Math.round(value * 100) / 100
export const round4 = (value: number) => Math.round(value * 10_000) / 10_000

export interface SeriesOptions {
  /** The base level per bucket before seasonality, noise, and group shares. */
  level: number
  /** Round to integers (counts) or two decimals (sums). */
  integer?: boolean
  /** Fix a measure's value instead of scaling a level: ratios and durations. */
  shape?: (index: number, bucket: string, groupIndex: number) => number
  /** Rendered in every point's group, after the dimensions. */
  extraGroup?: Group
  /** A bucket or group without data has no point at all, as a percentile has (no synthetic zero). */
  absentWhenEmpty?: boolean
  salt?: string
  /**
   * How `timeGrain=none` collapses the daily series of a group: counts add up, distinct users
   * count each returning person once (so fall below the sum), and rates and averages average.
   */
  wholeRange?: "sum" | "distinct" | "mean"
}

/**
 * kansoku's whole range (IR-4): one `bucket: null` point per group, collapsed from the daily
 * series the same query asks for at `timeGrain=day` (the seed treats the two alike), so a
 * whole-range answer agrees with its daily one: a sum is their sum, and distinct users lie between
 * the busiest day and the sum of the days.
 */
function wholeRangePoints(
  query: ParsedQuery,
  options: SeriesOptions,
  groups: readonly Group[],
): Point[] {
  assertWithinPoints(groups.length)
  const daily = bucketedPoints({ ...query, timeGrain: "day" }, options, groups)
  const byGroup = new Map<string, { group: Group; values: number[] }>()
  for (const point of daily) {
    const key = JSON.stringify(point.group)
    const entry = byGroup.get(key) ?? { group: point.group, values: [] }
    entry.values.push(point.value)
    byGroup.set(key, entry)
  }
  const mode = options.wholeRange ?? "sum"
  return [...byGroup.values()].map(({ group, values }, index) => {
    const sum = values.reduce((total, value) => total + value, 0)
    const value =
      mode === "mean"
        ? round4(sum / values.length)
        : mode === "distinct"
          ? Math.max(
              Math.max(...values),
              Math.round(sum * between(0.3, 0.55, query.seed, "distinct", index)),
            )
          : options.integer === false
            ? round2(sum)
            : sum
    return { bucket: null, group, value }
  })
}

/**
 * A bucketed series per group. Grouped series omit about one point in twenty, as kansoku omits
 * nonexistent groups, so charts meet real gaps; ungrouped series fill every bucket.
 */
export function seriesPoints(
  query: ParsedQuery,
  options: SeriesOptions,
  groups: readonly Group[] = groupsOf(query),
): Point[] {
  if (query.timeGrain === WHOLE_RANGE) return wholeRangePoints(query, options, groups)
  const grain = query.timeGrain ?? "day"
  assertWithinPoints(bucketsOf(query.from, query.to, grain).length * groups.length)
  return bucketedPoints(query, options, groups)
}

/** `seriesPoints` without the point bound, which a whole-range answer applies to its own size. */
function bucketedPoints(
  query: ParsedQuery,
  options: SeriesOptions,
  groups: readonly Group[],
): Point[] {
  const grain: TimeGrain = query.timeGrain === WHOLE_RANGE ? "day" : (query.timeGrain ?? "day")
  const buckets = bucketsOf(query.from, query.to, grain)
  const salt = options.salt ?? "series"
  // Cohort keys split a group rather than add one, so the noise, gaps, and shares are the
  // unsplit group's, and `in` plus `out` is the total.
  const baseIndexes = new Map<string, number>()
  for (const group of groups) {
    const key = baseKeyOf(group)
    if (!baseIndexes.has(key)) baseIndexes.set(key, baseIndexes.size)
  }
  const baseGroups = [...baseIndexes.keys()].map((key) =>
    Object.fromEntries(JSON.parse(key) as [string, GroupValue][]),
  )
  const shares = sharesOf(query.seed, baseGroups)
  const scale = grain === "hour" ? 1 / 24 : grain === "week" ? 7 : grain === "month" ? 30 : 1
  const grouped = baseGroups.some((group) => Object.keys(group).length > 0)
  const diagnostic = isDiagnosticOnly(query)
  const points: Point[] = []
  for (const [bucketIndex, bucket] of buckets.entries()) {
    // Diagnostic events exist only since capture began; a group without any has no point.
    const share = diagnostic ? diagnosticShare(bucket, grain) : 1
    for (const group of groups) {
      const groupIndex = baseIndexes.get(baseKeyOf(group)) ?? 0
      if (grouped && rng(query.seed, salt, "gap", bucketIndex, groupIndex) < 0.05) continue
      if (share === 0 && (grouped || options.absentWhenEmpty)) continue
      const noise = 0.85 + 0.3 * rng(query.seed, salt, "noise", bucketIndex, groupIndex)
      const raw = options.shape
        ? options.shape(bucketIndex, bucket, groupIndex)
        : options.level *
          scale *
          seasonOf(bucket) *
          noise *
          (shares[groupIndex] ?? 1) *
          cohortShareOf(group)
      // A level scales with the share of the bucket that has data; a fixed shape (a percentile,
      // a rate) is a property of the samples that exist, so it does not.
      const value = options.shape ? (share === 0 ? 0 : raw) : raw * share
      points.push({
        bucket,
        group: { ...group, ...options.extraGroup },
        value: options.integer === false ? round2(value) : Math.round(value),
      })
    }
  }
  return points
}

/** Unbucketed values per group: conversion ratios, retention sizes, and the like. */
export function perGroupValue(
  query: ParsedQuery,
  value: (group: Group, index: number) => number,
): Point[] {
  const groups = groupsOf(query)
  assertWithinPoints(groups.length)
  return groups.map((group, index) => ({ bucket: null, group, value: value(group, index) }))
}
