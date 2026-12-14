import {
  acceptsUserFilter,
  type FilterTerm,
  type TimeGrain,
  USER_ID_DIMENSION,
  WHOLE_RANGE,
} from "@kansoku-ui/api"

import { badRequest } from "../problems"
import type { ParsedQuery } from "../query"
import { fnv1a64, rng } from "../seed"
import { type FakeUser, type FakeUserEvent, historyOf, populationOf } from "../users"
import { type Answer, type GroupValue, type Point, vocabularyOf } from "./shared"

/**
 * kansoku's `user_id` filter (its IR-18) in the fake: a query naming users by `eq` or `in` is
 * answered from those users' histories in `users.ts`, so a profile's charts agree with the event
 * list beside them. A group of ORed `eq`/`in` terms, as a Meibo team sends, selects their union.
 * Other selections (`neq`, `user_id` ORed with another dimension) keep the synthetic answer.
 */

export interface PerUserContext {
  now: Date
  /** A saved cohort's member IDs, for `groupBy=cohort:<id>`. */
  cohortMembers: (id: string) => ReadonlySet<string>
}

const DAY_MS = 86_400_000
const SEED = fnv1a64("fake-user-sessions")
const NON_ACTIVITY = new Set(["identify", "identify_once", "alias", "group"])

function userIdTerms(query: ParsedQuery): FilterTerm[] {
  return query.filters.flatMap((group) =>
    group.terms.filter((term) => term.dimension === USER_ID_DIMENSION),
  )
}

/** Refuses `user_id` where kansoku does, with its code. */
export function assertUserFilterAccepted(query: ParsedQuery): void {
  if (userIdTerms(query).length > 0 && !acceptsUserFilter(query.route)) {
    throw badRequest("invalid_metric", `${query.route} does not accept the user_id filter`)
  }
}

/** The IDs a query selects, when each AND group naming `user_id` holds only `eq`/`in` terms. */
export function selectedUserIds(query: ParsedQuery): ReadonlySet<string> | null {
  let selected = null as Set<string> | null
  for (const group of query.filters) {
    const terms = group.terms.filter((term) => term.dimension === USER_ID_DIMENSION)
    if (terms.length === 0) continue
    if (
      terms.length !== group.terms.length ||
      terms.some((term) => term.op !== "eq" && term.op !== "in")
    ) {
      return null
    }
    // The group's terms are ORed: it selects the union of their IDs.
    const ids = new Set(
      terms.flatMap((term) => (Array.isArray(term.value) ? term.value : [term.value])).map(String),
    )
    const previous: Set<string> | null = selected
    selected = previous === null ? ids : new Set([...previous].filter((id: string) => ids.has(id)))
  }
  return selected
}

/** The other filters the fake can honour on a history: `event_name` equalities. */
function keepsRow(query: ParsedQuery, row: FakeUserEvent): boolean {
  return query.filters.every((group) => {
    const terms = group.terms.filter((term) => term.dimension !== USER_ID_DIMENSION)
    if (terms.length === 0) return true
    return terms.some((term) => {
      if (term.dimension !== "event_name") return true
      const values = new Set((Array.isArray(term.value) ? term.value : [term.value]).map(String))
      if (term.op === "eq" || term.op === "in") return values.has(row.eventName)
      if (term.op === "neq") return !values.has(row.eventName)
      return true
    })
  })
}

/** A session without a page view lands on the site's first page. */
const FALLBACK_PAGE = vocabularyOf("route").find((path) => path !== null) ?? "/"

/** A session's first-touch attributes, stable for the user and session. */
function sessionAttributes(
  row: FakeUserEvent,
  firstOfSession: FakeUserEvent,
): Record<string, GroupValue> {
  const pick = (dimension: string) => {
    const values = vocabularyOf(dimension).filter((value) => value !== null)
    const index = Math.floor(rng(SEED, row.sessionId, dimension) * values.length)
    return values.at(index) ?? null
  }
  return {
    channel: pick("channel"),
    referrer_host: pick("referrer_host"),
    device_class: pick("device_class"),
    browser_family: pick("browser_family"),
    os_family: pick("os_family"),
    country_code: pick("country_code"),
    entry_page: firstOfSession.path ?? FALLBACK_PAGE,
  }
}

function bucketOf(at: number, grain: TimeGrain | typeof WHOLE_RANGE | null): string | null {
  if (grain === null || grain === WHOLE_RANGE) return null
  const date = new Date(at)
  const day = date.toISOString().slice(0, 10)
  if (grain === "hour") return `${day} ${date.toISOString().slice(11, 13)}:00:00`
  if (grain === "day") return day
  if (grain === "month") return `${day.slice(0, 7)}-01`
  const weekday = (date.getUTCDay() + 6) % 7
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - weekday * DAY_MS,
  )
    .toISOString()
    .slice(0, 10)
}

interface Row {
  user: FakeUser
  event: FakeUserEvent
  session: Record<string, GroupValue>
  sessionStart: FakeUserEvent
}

function groupValue(dimension: string, row: Row, context: PerUserContext): GroupValue {
  const { event, user, session } = row
  if (dimension.startsWith("cohort:")) {
    return context.cohortMembers(dimension.slice("cohort:".length)).has(user.userId) ? "in" : "out"
  }
  if (dimension.startsWith("user:")) {
    const value = user.traits[dimension.slice("user:".length)]
    return value === undefined ? null : String(value)
  }
  const name = dimension.startsWith("session:") ? dimension.slice("session:".length) : dimension
  switch (name) {
    case "event_name":
      return event.eventName
    case "route":
      return event.path
    case "host":
      return event.host
    case "source":
      return event.source
    case "source_service":
      return event.sourceService
    case "organization":
      return user.organization?.organizationId ?? null
    case "exit_page":
      return null
    default:
      return session[name] ?? null
  }
}

type Reducer =
  | "count"
  | "page_views"
  | "users"
  | "sessions"
  | "revenue"
  | "custom_count"
  | "custom_users"

/** An ad-hoc custom metric's events (`events=a,b`), as kansoku reads the list. */
const customEventsOf = (query: ParsedQuery): ReadonlySet<string> =>
  new Set(
    (query.params.get("events") ?? "")
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name.length > 0),
  )

function reducerOf(query: ParsedQuery): Reducer | null {
  const measure = query.params.get("measure")
  switch (query.route) {
    case "events":
      return "count"
    case "page-views":
      return "page_views"
    case "users":
      return query.params.get("window") === null || query.params.get("window") === "calendar"
        ? "users"
        : null
    case "sessions":
      return measure === null || measure === "count" ? "sessions" : null
    case "acquisition":
      return measure === null || measure === "sessions"
        ? "sessions"
        : measure === "users"
          ? "users"
          : null
    case "revenue":
      return "revenue"
    case "custom": {
      // Only an ad-hoc count or unique count of named events, as the Reports' visitors ask.
      const adHoc = ["metric", "property", "denominatorEvents"].every(
        (name) => query.params.get(name) === null,
      )
      const aggregation = query.params.get("aggregation")
      if (!adHoc || customEventsOf(query).size === 0) return null
      return aggregation === "count"
        ? "custom_count"
        : aggregation === "unique_count"
          ? "custom_users"
          : null
    }
    default:
      return null
  }
}

/** The answer's points computed from the selected users' histories, absent where nothing happened. */
export function perUserPoints(
  query: ParsedQuery,
  ids: ReadonlySet<string>,
  context: PerUserContext,
): Point[] {
  const reducer = reducerOf(query)
  if (reducer === null) return []
  const from = query.from.getTime()
  const to = query.to.getTime()
  const groupBy =
    query.route === "acquisition" && query.groupBy.length === 0 ? ["channel"] : query.groupBy
  const customEvents = customEventsOf(query)
  const rows: Row[] = []
  for (const user of populationOf(context.now)) {
    if (!ids.has(user.userId)) continue
    const history = historyOf(user)
    const starts = new Map<string, FakeUserEvent>()
    for (const event of history)
      if (!starts.has(event.sessionId)) starts.set(event.sessionId, event)
    for (const event of history) {
      const sessionStart = starts.get(event.sessionId) as FakeUserEvent
      rows.push({ user, event, sessionStart, session: sessionAttributes(event, sessionStart) })
    }
  }
  const buckets = new Map<
    string,
    { bucket: string | null; group: Record<string, GroupValue>; keys: Set<string>; sum: number }
  >()
  for (const row of rows) {
    const { event } = row
    // A session belongs where it starts; everything else where it happens.
    const at = reducer === "sessions" ? row.sessionStart.at : event.at
    if (at < from || at >= to) continue
    if (!keepsRow(query, event)) continue
    if (reducer === "page_views" && !event.isPageView) continue
    if (reducer === "users" && NON_ACTIVITY.has(event.eventName)) continue
    if (reducer === "revenue" && event.eventName !== "payment_completed") continue
    if (
      (reducer === "custom_count" || reducer === "custom_users") &&
      !customEvents.has(event.eventName)
    ) {
      continue
    }
    const bucket = bucketOf(at, query.timeGrain)
    const group = Object.fromEntries(groupBy.map((name) => [name, groupValue(name, row, context)]))
    const key = JSON.stringify([bucket, group])
    const entry = buckets.get(key) ?? { bucket, group, keys: new Set<string>(), sum: 0 }
    if (reducer === "users" || reducer === "custom_users") entry.keys.add(row.user.userId)
    else if (reducer === "sessions") entry.keys.add(`${row.user.userId}/${event.sessionId}`)
    else if (reducer === "revenue") entry.sum += Number(event.properties.amount ?? 0)
    else entry.sum += 1
    buckets.set(key, entry)
  }
  return [...buckets.values()]
    .map((entry) => ({
      bucket: entry.bucket,
      group: entry.group,
      value:
        reducer === "users" || reducer === "custom_users" || reducer === "sessions"
          ? entry.keys.size
          : entry.sum,
    }))
    .toSorted((left, right) => String(left.bucket).localeCompare(String(right.bucket)))
}

/** Replaces a synthetic answer's points when the query names users the fake can follow. */
export function answerForUsers(
  query: ParsedQuery,
  answer: Answer,
  context: PerUserContext,
): Answer {
  const ids = selectedUserIds(query)
  if (ids === null) return answer
  return { ...answer, points: perUserPoints(query, ids, context) }
}
