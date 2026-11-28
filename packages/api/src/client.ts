import { z } from "zod"

import { KansokuError } from "./errors"
import { filterGroupToJson } from "./query/filters"
import type { MetricQuery, MetricQueryOf, MetricRoute } from "./query/model"
import { METRIC_ROUTES, routePath } from "./query/model"
import type { DateRange } from "./query/presets"
import { toWireParams } from "./query/wire"
import {
  type AnalysisInput,
  type AnalysisKind,
  type SavedAnalysis,
  savedAnalysis as savedAnalysisSchema,
} from "./wire/analysis"
import { schemaCatalog as schemaCatalogSchema } from "./wire/catalog"
import type { SchemaCatalog } from "./wire/catalog"
import {
  type Cohort,
  type CohortDefinition,
  type CohortSize,
  cohort as cohortSchema,
  cohortSize as cohortSizeSchema,
} from "./wire/cohort"
import {
  type CustomDefinition,
  type SavedMetric,
  savedMetric as savedMetricSchema,
} from "./wire/definition"
import { type Health, health as healthSchema } from "./wire/health"
import {
  mcpBreakdown,
  type McpBreakdownSelection,
  mcpObservationPage,
  mcpOverview,
  type McpSelection,
  mcpSessionPage,
  type McpSessionSelection,
} from "./wire/mcp"
import { type MetricResult, metricResult as metricResultSchema } from "./wire/metric-result"
import { problemDetails, relayPageError } from "./wire/problem"
import { connectionOf, type RelayConnection } from "./wire/relay"
import {
  type UserCounts,
  type UserDirectoryInput,
  type UserEvent,
  type UserEventsInput,
  type UserHost,
  type UserHostsInput,
  type UserProfile,
  type UserSummary,
  userCounts as userCountsSchema,
  userEventPage,
  userHosts as userHostsSchema,
  userProfile as userProfileSchema,
  userSummaryPage,
} from "./wire/users"

export interface PageArgs {
  first?: number
  after?: string
  last?: number
  before?: string
}

export interface KansokuClientOptions {
  baseUrl: string
  token: string
  fetch?: typeof globalThis.fetch
}

/** One probe's answer: 503 with a health body is an answer, not a failure of the call. */
export interface HealthProbe {
  httpStatus: number
  health: Health
}

const analysisPage = connectionOf(savedAnalysisSchema)
const cohortPage = connectionOf(cohortSchema)
const savedMetricPage = connectionOf(savedMetricSchema)
const memberPage = connectionOf(z.string())

type WithoutRoute<Query> = Query extends unknown ? Omit<Query, "route"> : never

type MetricMethods = {
  [Route in MetricRoute as CamelRoute<Route>]: (
    query: WithoutRoute<MetricQueryOf<Route>>,
  ) => Promise<MetricResult>
}

type CamelRoute<Route extends string> = Route extends `${infer Head}-${infer Tail}`
  ? `${Head}${Capitalize<CamelRoute<Tail>>}`
  : Route extends `${infer Head}/${infer Tail}`
    ? `${Head}${Capitalize<CamelRoute<Tail>>}`
    : Route

function camelRoute(route: string): string {
  return route.replace(/[-/](\w)/g, (_, letter: string) => letter.toUpperCase())
}

function isJsonMedia(contentType: string): boolean {
  const media = contentType.split(";", 1)[0]?.trim().toLowerCase()
  return media === "application/json" || media === "application/problem+json"
}

function parseJson(text: string): { ok: true; value: unknown } | { ok: false } {
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch {
    return { ok: false }
  }
}

function failureFrom(status: number, contentType: string, text: string): KansokuError {
  const body = isJsonMedia(contentType) ? parseJson(text) : ({ ok: false } as const)
  if (body.ok) {
    const problem = problemDetails.safeParse(body.value)
    if (problem.success) return KansokuError.fromProblem(problem.data)
    const relay = relayPageError.safeParse(body.value)
    if (relay.success) return KansokuError.fromRelayError(status, relay.data)
  }
  return KansokuError.unparseable(status, text)
}

function appendPage(params: URLSearchParams, { first, after, last, before }: PageArgs = {}) {
  if (first !== undefined) params.set("first", String(first))
  if (after !== undefined) params.set("after", after)
  if (last !== undefined) params.set("last", String(last))
  if (before !== undefined) params.set("before", before)
  return params
}

function pageParams(page?: PageArgs): URLSearchParams {
  return appendPage(new URLSearchParams(), page)
}

function rangeParams({ from, to }: DateRange): URLSearchParams {
  return new URLSearchParams({ from: from.toString(), to: to.toString() })
}

function setOptional(params: URLSearchParams, name: string, value: string | undefined) {
  if (value !== undefined) params.set(name, value)
}

function mcpParams({ from, to, server }: McpSelection): URLSearchParams {
  const params = new URLSearchParams({ from, to })
  setOptional(params, "server", server)
  return params
}

const ORDER_PARAM = { last_seen: "lastActivity", first_seen: "firstActivity" } as const

/** `/users`' parameters: each trait term and the cohort term is its own ANDed `filter`. */
export function userDirectoryParams(input: UserDirectoryInput & PageArgs): URLSearchParams {
  const params = new URLSearchParams()
  setOptional(params, "from", input.from)
  setOptional(params, "to", input.to)
  setOptional(params, "search", input.search)
  if (input.order !== undefined) params.set("order", ORDER_PARAM[input.order])
  for (const term of input.traits ?? []) {
    params.append("filter", JSON.stringify(filterGroupToJson({ terms: [term] })))
  }
  if (input.cohort) {
    const term = { dimension: "cohort", op: input.cohort.op, value: input.cohort.id }
    params.append("filter", JSON.stringify(term))
  }
  return appendPage(params, input)
}

/** One `eq` term for a single value and one `in` term for several; nothing for none. */
function appendInTerm(params: URLSearchParams, dimension: string, values: string[] | undefined) {
  if (values === undefined || values.length === 0) return
  const [only] = values
  const term =
    values.length === 1
      ? { dimension, op: "eq", value: only }
      : { dimension, op: "in", value: values }
  params.append("filter", JSON.stringify(term))
}

/** The range and `event_name` term shared by a user's history and its site list. */
function userSelectionParams(input: UserHostsInput): URLSearchParams {
  const params = new URLSearchParams()
  setOptional(params, "from", input.from)
  setOptional(params, "to", input.to)
  appendInTerm(params, "event_name", input.eventNames)
  return params
}

/**
 * `/users/{id}/events`' parameters: at most one `event_name` term and one `host` term, in that
 * order, each `eq` for one value and `in` for more; kansoku ANDs them.
 */
export function userEventsParams(input: UserEventsInput & PageArgs): URLSearchParams {
  const params = userSelectionParams(input)
  appendInTerm(params, "host", input.hosts)
  return appendPage(params, input)
}

/** `/users/{id}/hosts`' parameters: the history's range and event names, never a host term. */
export function userHostsParams(input: UserHostsInput): URLSearchParams {
  return userSelectionParams(input)
}

/** `/analyses`' parameters: the page, and an optional kind filter. */
export function analysisListParams(page?: PageArgs, filter: { kind?: AnalysisKind } = {}) {
  const params = pageParams(page)
  setOptional(params, "kind", filter.kind)
  return params
}

/** kansoku's revisions are integers in JSON; the UI holds them as text. */
function wireRevision(revision: string): string | number {
  return /^[1-9]\d*$/.test(revision) ? Number(revision) : revision
}

/** An analysis ID is server-assigned, but is still one path segment. */
const analysisPath = (id: string) => `/analyses/${encodeURIComponent(id)}`

/** Marks a failure of the collection route, so `isAnalysesUnavailable` can recognise it. */
async function onAnalysesCollection<Data>(run: () => Promise<Data>): Promise<Data> {
  try {
    return await run()
  } catch (error) {
    throw error instanceof KansokuError ? error.onCollection("analyses") : error
  }
}

/** A user ID is literal text that may hold `/`, `@` or `:`; it is one path segment. */
const userPath = (userId: string) => `/users/${encodeURIComponent(userId)}`

/**
 * The typed kansoku client. It holds a service token, so it is only ever constructed on the
 * server (ADR-1). Every method parses the response with the wire schema and throws `KansokuError`
 * for anything else.
 */
export function createKansokuClient({
  baseUrl,
  token,
  fetch: fetchImpl = globalThis.fetch,
}: KansokuClientOptions) {
  const base = baseUrl.replace(/\/+$/, "")

  async function send(
    method: string,
    path: string,
    params?: URLSearchParams,
    body?: unknown,
  ): Promise<{ status: number; contentType: string; text: string }> {
    const query = params?.toString()
    const url = `${base}${path}${query ? `?${query}` : ""}`
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      Accept: "application/json, application/problem+json",
    }
    if (body !== undefined) headers["Content-Type"] = "application/json"
    try {
      const response = await fetchImpl(url, {
        method,
        headers,
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      })
      return {
        status: response.status,
        contentType: response.headers.get("content-type") ?? "",
        text: await response.text(),
      }
    } catch (cause) {
      throw KansokuError.network(cause)
    }
  }

  async function request<Schema extends z.ZodType>(
    schema: Schema,
    method: string,
    path: string,
    params?: URLSearchParams,
    body?: unknown,
  ): Promise<z.output<Schema>> {
    const { status, contentType, text } = await send(method, path, params, body)
    if (status < 200 || status >= 300) throw failureFrom(status, contentType, text)
    const json = isJsonMedia(contentType) ? parseJson(text) : ({ ok: false } as const)
    const parsed = json.ok ? schema.safeParse(json.value) : undefined
    if (!parsed?.success) throw KansokuError.unparseable(status, text)
    return parsed.data
  }

  /** A delete answers 200 with a boolean (or 204); only the status matters. */
  async function deleteResource(path: string, params?: URLSearchParams): Promise<void> {
    const { status, contentType, text } = await send("DELETE", path, params)
    if (status < 200 || status >= 300) throw failureFrom(status, contentType, text)
  }

  async function probe(path: string): Promise<HealthProbe> {
    const { status, contentType, text } = await send("GET", path)
    const json = parseJson(text)
    const parsed = json.ok ? healthSchema.safeParse(json.value) : undefined
    if (!parsed?.success) throw failureFrom(status, contentType, text)
    return { httpStatus: status, health: parsed.data }
  }

  function run(query: MetricQuery): Promise<MetricResult> {
    return request(metricResultSchema, "GET", routePath(query.route), toWireParams(query))
  }

  const metrics = Object.fromEntries(
    METRIC_ROUTES.map((route) => [
      camelRoute(route),
      (query: Omit<MetricQuery, "route">) => run({ ...query, route } as MetricQuery),
    ]),
  ) as unknown as MetricMethods

  return {
    metrics: { ...metrics, run },
    cohorts: {
      list: (page?: PageArgs): Promise<RelayConnection<Cohort>> =>
        request(cohortPage, "GET", "/cohorts", pageParams(page)),
      create: (definition: CohortDefinition): Promise<Cohort> =>
        request(cohortSchema, "POST", "/cohorts", undefined, definition),
      get: (id: string): Promise<Cohort> => request(cohortSchema, "GET", `/cohorts/${id}`),
      update: (id: string, definition: CohortDefinition): Promise<Cohort> =>
        request(cohortSchema, "PUT", `/cohorts/${id}`, undefined, definition),
      delete: (id: string): Promise<void> => deleteResource(`/cohorts/${id}`),
      members: (id: string, args: DateRange & PageArgs): Promise<RelayConnection<string>> =>
        request(memberPage, "GET", `/cohorts/${id}/members`, appendPage(rangeParams(args), args)),
      /** Replaces the whole list; kansoku answers with the new size. */
      replaceMembers: (id: string, userIds: string[]): Promise<CohortSize> =>
        request(cohortSizeSchema, "PUT", `/cohorts/${id}/members`, undefined, { userIds }),
      size: (id: string, range: DateRange): Promise<CohortSize> =>
        request(cohortSizeSchema, "GET", `/cohorts/${id}/size`, rangeParams(range)),
    },
    definitions: {
      list: (page?: PageArgs): Promise<RelayConnection<SavedMetric>> =>
        request(savedMetricPage, "GET", "/metric-definitions", pageParams(page)),
      create: (definition: CustomDefinition): Promise<SavedMetric> =>
        request(savedMetricSchema, "POST", "/metric-definitions", undefined, definition),
      get: (id: string): Promise<SavedMetric> =>
        request(savedMetricSchema, "GET", `/metric-definitions/${id}`),
      update: (id: string, definition: CustomDefinition): Promise<SavedMetric> =>
        request(savedMetricSchema, "PUT", `/metric-definitions/${id}`, undefined, definition),
      delete: (id: string): Promise<void> => deleteResource(`/metric-definitions/${id}`),
    },
    /**
     * Saved analyses (kansoku's IR-19). The collection calls mark their failures with
     * `resource: "analyses"`; replace and delete send the revision last read and fail with 409
     * `analysis_revision_conflict` when it is stale.
     */
    analyses: {
      list: (
        page?: PageArgs,
        filter: { kind?: AnalysisKind } = {},
      ): Promise<RelayConnection<SavedAnalysis>> =>
        onAnalysesCollection(() =>
          request(analysisPage, "GET", "/analyses", analysisListParams(page, filter)),
        ),
      get: (id: string): Promise<SavedAnalysis> =>
        request(savedAnalysisSchema, "GET", analysisPath(id)),
      create: (input: AnalysisInput): Promise<SavedAnalysis> =>
        onAnalysesCollection(() =>
          request(savedAnalysisSchema, "POST", "/analyses", undefined, input),
        ),
      replace: (id: string, input: AnalysisInput, revision: string): Promise<SavedAnalysis> =>
        request(savedAnalysisSchema, "PUT", analysisPath(id), undefined, {
          ...input,
          revision: wireRevision(revision),
        }),
      delete: (id: string, revision: string): Promise<void> =>
        deleteResource(analysisPath(id), new URLSearchParams({ revision })),
    },
    users: {
      list: (input: UserDirectoryInput & PageArgs = {}): Promise<RelayConnection<UserSummary>> =>
        request(userSummaryPage, "GET", "/users", userDirectoryParams(input)),
      /** An unknown, another account's or an erased user is the same `user_not_found` 404. */
      get: (userId: string): Promise<UserProfile> =>
        request(userProfileSchema, "GET", userPath(userId)),
      events: (
        userId: string,
        input: UserEventsInput & PageArgs = {},
      ): Promise<RelayConnection<UserEvent>> =>
        request(userEventPage, "GET", `${userPath(userId)}/events`, userEventsParams(input)),
      /** The sites a user has history on; the same `user_not_found` 404 as `events`. */
      hosts: (userId: string, input: UserHostsInput = {}): Promise<UserHost[]> =>
        request(userHostsSchema, "GET", `${userPath(userId)}/hosts`, userHostsParams(input)),
      /** Exact distinct identified and anonymous-only subjects active in the range. */
      counts: (range: DateRange): Promise<UserCounts> =>
        request(userCountsSchema, "GET", "/users/activity-counts", rangeParams(range)),
    },
    mcp: {
      overview: (input: McpSelection) =>
        request(mcpOverview, "GET", "/mcp/overview", mcpParams(input)),
      breakdown: (input: McpBreakdownSelection) => {
        const params = mcpParams(input)
        params.set("by", input.by)
        setOptional(params, "tool", input.tool)
        return request(mcpBreakdown, "GET", "/mcp/breakdown", params)
      },
      sessions: (input: McpSelection & PageArgs) =>
        request(mcpSessionPage, "GET", "/mcp/sessions", appendPage(mcpParams(input), input)),
      sessionEvents: (sessionId: string, input: McpSessionSelection & PageArgs) =>
        request(
          mcpObservationPage,
          "GET",
          `/mcp/sessions/${encodeURIComponent(sessionId)}/events`,
          appendPage(mcpParams(input), input),
        ),
    },
    schemas: {
      catalog: (): Promise<SchemaCatalog> => request(schemaCatalogSchema, "GET", "/v1/schemas"),
    },
    health: {
      live: (): Promise<HealthProbe> => probe("/health/live"),
      ready: (): Promise<HealthProbe> => probe("/health/ready"),
    },
  }
}

export type KansokuClient = ReturnType<typeof createKansokuClient>
