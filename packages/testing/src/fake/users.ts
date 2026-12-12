import {
  type FilterGroup,
  type FilterScalar,
  type FilterTerm,
  isCanonicalHost,
  MAX_RANGE_DAYS,
  MAX_USER_EVENT_NAMES,
  MAX_USER_HOST_VALUES,
  MAX_USER_HOSTS,
  MAX_USER_SEARCH_LENGTH,
  MAX_USER_TRAIT_FILTERS,
  parseFilterGrammar,
} from "@kansoku-ui/api"

import { vocabularyOf } from "./metrics/shared"
import { badRequest, Problem } from "./problems"
import { fnv1a64, rng } from "./seed"
import { type Page, paginate } from "./store"

/**
 * The fake's identified users: a deterministic population of `user-001` to `user-240` with
 * governed traits, activity, identity evidence and a lazily generated event history, served at
 * kansoku's users routes (its IR-17). Behavioural cohort members are drawn from it, so a member link
 * always lands on a user the fake can profile. Everything depends on the seed and the UTC day of
 * `now` only, so a pinned clock gives byte-identical answers.
 */

export const POPULATION_SIZE = 240

/** Fixed-width IDs, in population order. */
/**
 * Shōmei-shaped IDs that some fixture users go by instead of `user-NNN`, so a fake started for
 * the Meibo directory tests (ADR-17) has users the fake directory can name. Empty by default.
 */
let aliases: ReadonlyMap<number, string> = new Map()

export function setUserAliases(byIndex: ReadonlyMap<number, string>): void {
  aliases = byIndex
}

export const userIdAt = (index: number) =>
  aliases.get(index) ?? `user-${String(index + 1).padStart(3, "0")}`

const SEED = fnv1a64("fake-users")
const DAY_MS = 86_400_000
const MINUTE_MS = 60_000
/** Users whose index is a multiple of this have identity events only, so null activity. */
const IDENTITY_ONLY_EVERY = 80

type TraitValue = string | number
export type Traits = Record<string, TraitValue>

export interface FakeUser {
  index: number
  userId: string
  traits: Traits
  /** Epoch milliseconds, or null for a user with identity events only. */
  firstActivity: number | null
  lastActivity: number | null
  /** When identify set the traits: just after the first activity, or alone for identity-only users. */
  identifiedAt: number
  evidence: Record<string, number>
  resolvedAnonymous: number
  organization: { organizationId: string; traits: Record<string, TraitValue> } | null
}

export interface FakeUserEvent {
  eventId: string
  eventName: string
  occurredAt: string
  source: string
  sourceService: string
  sessionId: string
  host: string | null
  path: string | null
  isPageView: boolean
  properties: Record<string, string | number | boolean>
  /** The event's position in the user's whole history, for a stable cursor. */
  seq: number
  at: number
}

const TRAITS = ["plan", "role", "country", "signup_source", "initial_plan", "company_size"]

function pick<Value>(values: readonly Value[], ...salts: (string | number)[]): Value {
  return values[Math.floor(rng(SEED, ...salts) * values.length)] as Value
}

/** Values come from the same vocabulary as the fake's `user:` breakdowns, so cells agree. */
function traitsOf(index: number): Traits {
  const traits: Traits = {}
  for (const name of TRAITS) {
    const value = pick(vocabularyOf(`user:${name}`), index, "trait", name)
    if (value === null) continue
    traits[name] = name === "company_size" ? Number(value) : value
  }
  return traits
}

const startOfDay = (now: Date) => Math.floor(now.getTime() / DAY_MS) * DAY_MS

function activityOf(index: number, now: Date): { first: number; last: number } | null {
  if ((index + 1) % IDENTITY_ONLY_EVERY === 0) return null
  const today = startOfDay(now)
  const roll = rng(SEED, index, "recency")
  // A few active today, most within the month, some dormant for months.
  const lastDaysAgo =
    roll < 0.08 ? 0 : roll < 0.75 ? 1 + Math.floor(roll * 30) : 60 + Math.floor(roll * 40)
  const spanDays = Math.floor(rng(SEED, index, "span") * 90)
  const minuteOfDay = (salt: string) => Math.floor(rng(SEED, index, salt) * 1_400)
  const last = today - lastDaysAgo * DAY_MS + minuteOfDay("last-minute") * MINUTE_MS
  const first = Math.min(
    last,
    today - (lastDaysAgo + spanDays) * DAY_MS + minuteOfDay("first-minute") * MINUTE_MS,
  )
  // Today's activity cannot be later than now.
  return { first: Math.min(first, now.getTime()), last: Math.min(last, now.getTime()) }
}

function organizationOf(index: number): FakeUser["organization"] {
  const id = pick(vocabularyOf("organization"), index, "organization")
  if (id === null) return null
  const plan = pick(vocabularyOf("org:plan"), id, "org-plan")
  return { organizationId: id, traits: plan === null ? {} : { plan } }
}

function userAt(index: number, now: Date): FakeUser {
  const activity = activityOf(index, now)
  const roll = (salt: string, high: number) => Math.floor(rng(SEED, index, salt) * high)
  return {
    index,
    userId: userIdAt(index),
    traits: traitsOf(index),
    firstActivity: activity?.first ?? null,
    lastActivity: activity?.last ?? null,
    identifiedAt: activity
      ? Math.min(activity.first + MINUTE_MS, now.getTime())
      : startOfDay(now) - (1 + (index % 50)) * DAY_MS,
    evidence: {
      cookie: 1 + roll("cookie", 3),
      device: roll("device", 3),
      email_hmac: roll("email", 2),
      email_sha256: 0,
      fingerprint: roll("fingerprint", 2),
    },
    resolvedAnonymous: activity ? roll("stitched", 4) : 0,
    organization: organizationOf(index),
  }
}

/** The whole population for the UTC day of `now`. */
export function populationOf(now: Date): FakeUser[] {
  return Array.from({ length: POPULATION_SIZE }, (_, index) => userAt(index, now))
}

const PAGES = vocabularyOf("route").filter((path): path is string => path !== null)
const FEATURES = vocabularyOf("prop:feature").filter((name): name is string => name !== null)
/**
 * The sites users visit. A user at population index `i` visits the first `1 + (i % 3)`, so
 * `user-001` has one site, `user-002` two and `user-003` three; visit `k`'s page views use
 * `HOSTS[k % visited]`, so the signup visit is always on `www.example.com`. Actions are server
 * events with no host.
 */
export const HOSTS = ["www.example.com", "app.example.com", "docs.example.com"] as const
const iso = (at: number) => new Date(at).toISOString()

/** One user's resolved history, oldest first: identify at signup, then page views and actions. */
export function historyOf(user: FakeUser): FakeUserEvent[] {
  const rows: Omit<FakeUserEvent, "seq" | "eventId">[] = []
  const session = (k: number) => `s-${user.userId}-${k}`
  const base = { source: "web", sourceService: "storefront" }
  const visited = 1 + (user.index % HOSTS.length)
  const view = (at: number, path: string, k: number) => {
    const host = HOSTS[k % visited] as string
    rows.push({
      ...base,
      eventName: "page_view",
      at,
      occurredAt: iso(at),
      sessionId: session(k),
      host,
      path,
      isPageView: true,
      properties: { url: `https://${host}${path}` },
    })
  }
  const action = (
    at: number,
    eventName: string,
    properties: FakeUserEvent["properties"],
    k: number,
  ) =>
    rows.push({
      ...base,
      eventName,
      at,
      occurredAt: iso(at),
      sessionId: session(k),
      host: null,
      path: null,
      isPageView: false,
      properties,
    })

  const { firstActivity: first, lastActivity: last } = user
  if (first === null || last === null) {
    // Identity events only: a profile without activity.
    action(user.identifiedAt, "identify", user.traits, 0)
    return finish(user, rows)
  }
  // A pre-login page view in the signup session, stitched to the user, then identify.
  view(first, pick(PAGES, user.index, "landing"), 0)
  action(user.identifiedAt, "identify", user.traits, 0)
  // Visits: a few sessions spread over the user's activity, each a short run of events.
  const sessions = 2 + Math.floor(rng(SEED, user.index, "sessions") * 10)
  const span = Math.max(last - first - 30 * MINUTE_MS, 0)
  let k = 0
  for (let visit = 1; visit <= sessions; visit += 1) {
    const start = first + 2 * MINUTE_MS + Math.floor((span * visit) / (sessions + 1))
    const length = 1 + Math.floor(rng(SEED, user.index, visit, "length") * 6)
    for (let step = 0; step < length; step += 1) {
      k += 1
      // Within the user's activity, so the history agrees with the directory's extrema.
      const at = Math.max(first, Math.min(start + step * 3 * MINUTE_MS, last - MINUTE_MS))
      const kind = rng(SEED, user.index, k, "kind")
      if (kind < 0.55) view(at, pick(PAGES, user.index, k, "path"), visit)
      else if (kind < 0.9) {
        action(at, "feature_used", { feature: pick(FEATURES, user.index, k, "feature") }, visit)
        // Some actions come in pairs at the same instant, so paging crosses equal timestamps.
        if (kind < 0.62) {
          action(at, "feature_used", { feature: pick(FEATURES, user.index, k, "f2") }, visit)
        }
      } else {
        const plan = typeof user.traits.plan === "string" ? user.traits.plan : "pro"
        action(at, "payment_completed", { amount: 9 + Math.floor(kind * 90), plan }, visit)
      }
    }
  }
  if (last > first + MINUTE_MS) view(last, pick(PAGES, user.index, "exit"), sessions + 1)
  return finish(user, rows)
}

function finish(user: FakeUser, rows: Omit<FakeUserEvent, "seq" | "eventId">[]): FakeUserEvent[] {
  return rows
    .map((row, seq) => ({
      ...row,
      seq,
      eventId: `evt-${user.userId}-${String(seq).padStart(4, "0")}`,
    }))
    .toSorted((left, right) => left.at - right.at || left.seq - right.seq)
}

const ACTIVITY_EXCLUDED = new Set(["identify", "identify_once", "alias", "group"])

const activeIn = (user: FakeUser, from: number, to: number) =>
  historyOf(user).some(
    (row) => !ACTIVITY_EXCLUDED.has(row.eventName) && row.at >= from && row.at < to,
  )

// --- request parsing, with kansoku's codes (`invalid_users_query` for the resource's own rules) ---

const invalid = (detail: string) => badRequest("invalid_users_query", detail)

function assertKnownParameters(params: URLSearchParams, accepted: readonly string[]): void {
  for (const name of new Set(params.keys())) {
    if (!accepted.includes(name)) {
      throw badRequest("unsupported_query_parameter", `unsupported query parameter: ${name}`)
    }
    if (name !== "filter" && params.getAll(name).length > 1) {
      throw badRequest("invalid_query_parameter", "only filter and exclude may be repeated")
    }
  }
}

function parseDay(text: string, name: string): number {
  const at = Date.parse(`${text}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(at) || iso(at).slice(0, 10) !== text) {
    throw invalid(`${name} must be a calendar date, YYYY-MM-DD`)
  }
  return at
}

/** Optional paired `[from, to)` of 1..366 days. */
export function rangeOf(
  params: URLSearchParams,
  required = false,
): { from: number; to: number } | null {
  const from = params.get("from")
  const to = params.get("to")
  if (from === null && to === null) {
    if (required) throw invalid("activity counts require from and to")
    return null
  }
  if (from === null || to === null) throw invalid("from and to must be supplied together")
  const range = { from: parseDay(from, "from"), to: parseDay(to, "to") }
  if (range.from >= range.to) throw invalid("from must precede the exclusive to date")
  if ((range.to - range.from) / DAY_MS > MAX_RANGE_DAYS) {
    throw invalid(`a range spans at most ${MAX_RANGE_DAYS} days`)
  }
  return range
}

function parseBots(params: URLSearchParams): void {
  const text = params.get("includeBots")
  if (text !== null && text !== "true" && text !== "false") {
    throw invalid("includeBots must be true or false")
  }
}

function filterGroups(params: URLSearchParams): FilterGroup[] {
  return params.getAll("filter").map((text) => {
    try {
      return parseFilterGrammar(text)
    } catch (error) {
      throw badRequest("invalid_filter", error instanceof Error ? error.message : String(error))
    }
  })
}

export interface DirectorySelection {
  range: { from: number; to: number } | null
  search: string | null
  order: "lastActivity" | "firstActivity"
  traits: FilterTerm[]
  cohort: { id: string; op: "eq" | "neq" } | null
}

export function parseDirectory(params: URLSearchParams): DirectorySelection {
  assertKnownParameters(params, [
    "from",
    "to",
    "search",
    "order",
    "includeBots",
    "filter",
    "first",
    "after",
    "last",
    "before",
  ])
  parseBots(params)
  const search = params.get("search")
  if (search !== null && ([...search].length < 1 || [...search].length > MAX_USER_SEARCH_LENGTH)) {
    throw invalid(`search must contain 1..${MAX_USER_SEARCH_LENGTH} Unicode code points`)
  }
  const order = params.get("order") ?? "lastActivity"
  if (order !== "lastActivity" && order !== "firstActivity") throw invalid("unsupported user order")
  const traits: FilterTerm[] = []
  let cohort: DirectorySelection["cohort"] = null
  for (const group of filterGroups(params)) {
    if (group.terms.length !== 1) throw invalid("OR filters are not supported")
    const [term] = group.terms as [FilterTerm]
    if (term.dimension === "cohort" && cohort === null && (term.op === "eq" || term.op === "neq")) {
      cohort = { id: String(term.value), op: term.op }
    } else if (term.dimension.startsWith("user:") && traits.length < MAX_USER_TRAIT_FILTERS) {
      traits.push(term)
    } else {
      throw invalid("only eight user traits and one cohort filter are supported")
    }
  }
  return { range: rangeOf(params), search, order, traits, cohort }
}

function compare(actual: TraitValue, expected: FilterScalar): number {
  if (typeof actual === "number") return actual - Number(expected)
  return actual < String(expected) ? -1 : actual > String(expected) ? 1 : 0
}

/** A missing trait matches only `unset`, as a SQL comparison with NULL does. */
function matchesTerm(traits: Traits, term: FilterTerm): boolean {
  const actual = traits[term.dimension.slice("user:".length)]
  if (term.op === "set") return actual !== undefined
  if (term.op === "unset") return actual === undefined
  if (actual === undefined || term.value === undefined) return false
  const values = Array.isArray(term.value) ? term.value : [term.value]
  switch (term.op) {
    case "eq":
      return compare(actual, values[0] as FilterScalar) === 0
    case "neq":
      return compare(actual, values[0] as FilterScalar) !== 0
    case "in":
      return values.some((value) => compare(actual, value) === 0)
    case "contains":
      return String(actual).toLowerCase().includes(String(values[0]).toLowerCase())
    case "gt":
      return compare(actual, values[0] as FilterScalar) > 0
    case "lt":
      return compare(actual, values[0] as FilterScalar) < 0
  }
}

const MAX_MS = 9_999_999_999_999
const desc = (at: number) => String(MAX_MS - at).padStart(13, "0")

export interface UserSummaryWire {
  userId: string
  traits: Traits
  firstActivityAt: string | null
  lastActivityAt: string | null
}

const summaryOf = (user: FakeUser): UserSummaryWire => ({
  userId: user.userId,
  traits: user.traits,
  firstActivityAt: user.firstActivity === null ? null : iso(user.firstActivity),
  lastActivityAt: user.lastActivity === null ? null : iso(user.lastActivity),
})

/** The directory, ordered by the chosen timestamp descending, null last, then user ID. */
export function directoryPage(
  now: Date,
  params: URLSearchParams,
  selection: DirectorySelection,
  cohortMembers: ReadonlySet<string> | null,
): Page<UserSummaryWire> {
  const { range, search, order, traits, cohort } = selection
  const needle = search?.toLowerCase()
  const stamp = (user: FakeUser) =>
    order === "lastActivity" ? user.lastActivity : user.firstActivity
  const key = (user: FakeUser) => {
    const at = stamp(user)
    return `${at === null ? "1" : "0"}|${at === null ? "" : desc(at)}|${user.userId}`
  }
  const rows = populationOf(now)
    .filter((user) => needle === undefined || user.userId.toLowerCase().includes(needle))
    .filter((user) => traits.every((term) => matchesTerm(user.traits, term)))
    .filter((user) => {
      if (!cohort || !cohortMembers) return true
      return cohortMembers.has(user.userId) === (cohort.op === "eq")
    })
    .filter((user) => range === null || activeIn(user, range.from, range.to))
    .map((user) => ({ user, key: key(user) }))
    .toSorted((left, right) => (left.key < right.key ? -1 : left.key > right.key ? 1 : 0))
  const page = paginate(rows, params, order === "lastActivity" ? "ul" : "uf", (row) => row.key)
  return {
    ...page,
    edges: page.edges.map((edge) => ({ ...edge, node: summaryOf(edge.node.user) })),
  }
}

function userOrNotFound(now: Date, userId: string): FakeUser {
  for (const [index, alias] of aliases) if (alias === userId) return userAt(index, now)
  const match = /^user-(\d{3})$/.exec(userId)
  const index = match ? Number(match[1]) - 1 : -1
  if (index < 0 || index >= POPULATION_SIZE) {
    throw new Problem(404, "user_not_found", "user does not exist in this account")
  }
  return userAt(index, now)
}

export function profileOf(now: Date, userId: string, params: URLSearchParams) {
  assertKnownParameters(params, [])
  const user = userOrNotFound(now, userId)
  const observedAt = iso(user.identifiedAt)
  return {
    userId: user.userId,
    traits: Object.fromEntries(
      Object.entries(user.traits).map(([name, value]) => [
        name,
        // Every tenth user set their traits once, at signup.
        { value, observedAt, operation: user.index % 10 === 3 ? "set_once" : "set" },
      ]),
    ),
    firstActivityAt: user.firstActivity === null ? null : iso(user.firstActivity),
    lastActivityAt: user.lastActivity === null ? null : iso(user.lastActivity),
    retainedEventCount: historyOf(user).length,
    identityEvidence: user.evidence,
    resolvedAnonymousCount: user.resolvedAnonymous,
    organization: user.organization,
  }
}

const EVENT_NAME = /^[a-z0-9_.:-]{1,128}$/

/** Is this filter text kansoku's JSON OR form, even with a single alternative? */
function isOrJson(text: string): boolean {
  if (!text.trimStart().startsWith("{")) return false
  try {
    const parsed: unknown = JSON.parse(text)
    return typeof parsed === "object" && parsed !== null && "or" in parsed
  } catch {
    return false
  }
}

/**
 * A history's or site list's filter terms. kansoku's request middleware parses them with the
 * shared filter parser but answers its failures as `invalid_users_query` on these two routes, and
 * OR groups, even of one term, are outside the users grammar.
 */
function userTermsOf(params: URLSearchParams): FilterTerm[] {
  return params.getAll("filter").map((text) => {
    let group: FilterGroup
    try {
      group = parseFilterGrammar(text)
    } catch (error) {
      throw invalid(error instanceof Error ? error.message : String(error))
    }
    const [term] = group.terms
    if (group.terms.length !== 1 || !term || isOrJson(text)) {
      throw invalid("OR filters are not supported")
    }
    if (term.op === "in") {
      const values = Array.isArray(term.value) ? term.value : []
      if (values.length < 1 || values.length > 100) {
        throw invalid("in requires 1..100 scalar values")
      }
    }
    return term
  })
}

const valuesOf = (term: FilterTerm): unknown[] =>
  term.value === undefined ? [] : Array.isArray(term.value) ? term.value : [term.value]

function eventNamesOf(term: FilterTerm): Set<string> {
  if (term.op !== "eq" && term.op !== "in") throw invalid("history requires event_name eq/in")
  const names = valuesOf(term)
  if (names.length < 1 || names.length > MAX_USER_EVENT_NAMES) {
    throw invalid(`event names require 1..${MAX_USER_EVENT_NAMES} values`)
  }
  if (names.some((name) => typeof name !== "string")) throw invalid("event names must be strings")
  if ((names as string[]).some((name) => !EVENT_NAME.test(name)))
    throw invalid("invalid event name")
  return new Set(names as string[])
}

function hostsOfTerm(term: FilterTerm): Set<string> {
  if (term.op !== "eq" && term.op !== "in") throw invalid("host requires eq/in")
  const shaped =
    (term.op === "eq" && typeof term.value === "string") ||
    (term.op === "in" && Array.isArray(term.value))
  if (!shaped) throw invalid("host requires a string for eq or an array of strings for in")
  // Counted before deduplication, as kansoku counts them.
  const hosts = valuesOf(term)
  if (hosts.length < 1 || hosts.length > MAX_USER_HOST_VALUES) {
    throw invalid(`hosts require 1..${MAX_USER_HOST_VALUES} values`)
  }
  if (hosts.some((host) => typeof host !== "string" || !isCanonicalHost(host))) {
    throw invalid(
      "host values must be canonical lowercase hostnames without scheme, port, path or trailing dot",
    )
  }
  return new Set(hosts as string[])
}

interface HistorySelection {
  names: Set<string> | null
  hosts: Set<string> | null
}

/** kansoku's `validateHistory`: at most one `event_name` and one `host` term, each eq/in. */
function historySelectionOf(params: URLSearchParams): HistorySelection {
  const terms = userTermsOf(params)
  const dimensions = new Set(terms.map((term) => term.dimension))
  if (terms.length > 2 || dimensions.size !== terms.length) {
    throw invalid("history accepts at most one event_name and one host term")
  }
  const selection: HistorySelection = { names: null, hosts: null }
  for (const term of terms) {
    if (term.dimension === "event_name") selection.names = eventNamesOf(term)
    else if (term.dimension === "host") selection.hosts = hostsOfTerm(term)
    else throw invalid("history requires event_name or host eq/in")
  }
  return selection
}

/** kansoku's `validateHostFacet`: at most one `event_name` term, and never a host term. */
function hostFacetSelectionOf(params: URLSearchParams): HistorySelection {
  const terms = userTermsOf(params)
  if (terms.some((term) => term.dimension === "host")) {
    throw invalid("hosts does not accept a host filter")
  }
  if (terms.length > 1 || terms.some((term) => term.dimension !== "event_name")) {
    throw invalid("hosts accepts one event_name eq/in term")
  }
  const [term] = terms
  return { names: term ? eventNamesOf(term) : null, hosts: null }
}

/** One user's rows under a selection, oldest first; null hosts never match a host term. */
function selectedRows(
  user: FakeUser,
  range: { from: number; to: number } | null,
  { names, hosts }: HistorySelection,
): FakeUserEvent[] {
  return historyOf(user)
    .filter((row) => names === null || names.has(row.eventName))
    .filter((row) => hosts === null || (row.host !== null && hosts.has(row.host)))
    .filter((row) => range === null || (row.at >= range.from && row.at < range.to))
}

/** Newest first, ties by position descending (kansoku: occurrence, receipt, event ID). */
const historyKey = (row: FakeUserEvent) =>
  `${desc(row.at)}|${String(9_999 - row.seq).padStart(4, "0")}`

export function historyPage(now: Date, userId: string, params: URLSearchParams) {
  assertKnownParameters(params, [
    "from",
    "to",
    "includeBots",
    "filter",
    "first",
    "after",
    "last",
    "before",
  ])
  parseBots(params)
  const range = rangeOf(params)
  const selection = historySelectionOf(params)
  const user = userOrNotFound(now, userId)
  const rows = selectedRows(user, range, selection)
    .map((row) => ({ row, key: historyKey(row) }))
    .toSorted((left, right) => (left.key < right.key ? -1 : 1))
  const page = paginate(rows, params, "h", (entry) => entry.key)
  return {
    ...page,
    edges: page.edges.map((edge) => {
      const { seq: _seq, at: _at, ...node } = edge.node.row
      return { ...edge, node }
    }),
  }
}

export interface UserHostWire {
  host: string | null
  eventCount: number
  lastOccurredAt: string
}

/**
 * kansoku's `GET /users/{id}/hosts`: the user's rows under the history's selection, counted by
 * host, ordered by count descending then host, with the null entry last and zero counts absent.
 */
export function hostsOf(now: Date, userId: string, params: URLSearchParams) {
  assertKnownParameters(params, ["from", "to", "includeBots", "filter"])
  parseBots(params)
  const range = rangeOf(params)
  const selection = hostFacetSelectionOf(params)
  const user = userOrNotFound(now, userId)
  const byHost = new Map<string | null, UserHostWire>()
  for (const row of selectedRows(user, range, selection)) {
    const entry = byHost.get(row.host)
    if (entry === undefined) {
      byHost.set(row.host, { host: row.host, eventCount: 1, lastOccurredAt: row.occurredAt })
    } else {
      entry.eventCount += 1
      if (row.occurredAt > entry.lastOccurredAt) entry.lastOccurredAt = row.occurredAt
    }
  }
  if (byHost.size > MAX_USER_HOSTS) {
    throw badRequest(
      "user_hosts_too_large",
      `user hosts exceed ${MAX_USER_HOSTS} entries; narrow the selection`,
    )
  }
  const hosts = [...byHost.values()].toSorted((left, right) => {
    if (left.host === null) return 1
    if (right.host === null) return -1
    return (
      right.eventCount - left.eventCount ||
      (left.host < right.host ? -1 : left.host > right.host ? 1 : 0)
    )
  })
  return { hosts }
}

/** Identified users active in the range; the server adds anonymous so the sum is `/metrics/users`. */
export function identifiedActive(now: Date, range: { from: number; to: number }): number {
  return populationOf(now).filter((user) => activeIn(user, range.from, range.to)).length
}

export function parseCounts(params: URLSearchParams): { from: number; to: number } {
  assertKnownParameters(params, ["from", "to", "includeBots"])
  parseBots(params)
  return rangeOf(params, true) as { from: number; to: number }
}
