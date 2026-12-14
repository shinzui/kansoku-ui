import { parseDate } from "@internationalized/date"
import {
  analysisInput,
  analysisKind,
  CONVERSION_EVENT_NAME,
  customDefinition,
  fromSearch,
  type HealthProbe,
  isCanonicalHost,
  type KansokuClient,
  KansokuError,
  mcpBreakdownSelection,
  mcpSelection,
  mcpSessionSelection,
  MAX_USER_SEARCH_LENGTH,
  MAX_USER_TRAIT_FILTERS,
  metricFilterTerm,
  metricQuerySearchSchema,
  cohortDefinition,
  type UserDirectoryInput,
} from "@kansoku-ui/api"
import {
  type ConnectionSummary,
  loadConnections,
  toConnectionSummary,
} from "@kansoku-ui/api/server"
import { createServerFn } from "@tanstack/react-start"
import { getCookie, setCookie } from "@tanstack/react-start/server"
import { z } from "zod"

import { MAX_HISTORY_SITES } from "@/features/users/profile/search"

import { attempt, attemptMcp, clientFor } from "./kansoku.server"
import { meiboDirectory } from "./meibo.server"
import { snapshotTeamCohort } from "./team-cohorts"
import { teamMetricSlot, withTeam } from "./team-metrics"
import { listTeamUsers, listUsersByName as usersByName } from "./team-users"

export const CONNECTION_COOKIE = "kansoku-ui.connection"

const connectionId = z.string().min(1)
const withConnection = z.object({ connectionId })
const withId = withConnection.extend({ id: z.string().min(1) })
const page = {
  first: z.number().int().optional(),
  after: z.string().optional(),
  last: z.number().int().optional(),
  before: z.string().optional(),
}
const pageSchema = z.object(page)
export type PageInput = z.infer<typeof pageSchema>

const withPage = withConnection.extend({ page: pageSchema.default({}) })
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const dateRange = { from: calendarDate, to: calendarDate }

function range(input: { from: string; to: string }) {
  return { from: parseDate(input.from), to: parseDate(input.to) }
}

/**
 * Metric queries are read-only but POST: up to 16 KiB of filter JSON, encoded again into a URL,
 * would not fit the server's request-line limit.
 */
export const runMetric = createServerFn({ method: "POST" })
  .validator(withConnection.extend({ query: metricQuerySearchSchema }))
  .handler(({ data }) =>
    attempt(() => clientFor(data.connectionId).metrics.run(fromSearch(data.query))),
  )

/**
 * A metric narrowed to one Meibo team (ADR-17). The browser names the team; its members' analytics
 * IDs are added here by `withTeam`, which refuses with `team_unavailable` when the figure could not
 * be exact.
 */
export const runTeamMetric = createServerFn({ method: "POST" })
  .validator(
    withConnection.extend({
      query: metricQuerySearchSchema,
      team: z.string().regex(/^[a-z]+_[0-9a-z]{1,64}$/),
    }),
  )
  .handler(({ data }) =>
    attempt(async () => {
      const query = await withTeam(meiboDirectory(), fromSearch(data.query), data.team)
      return teamMetricSlot(() => clientFor(data.connectionId).metrics.run(query))
    }),
  )

export const readMcpOverview = createServerFn({ method: "GET" })
  .validator(withConnection.extend({ selection: mcpSelection }))
  .handler(({ data }) =>
    attemptMcp(() => clientFor(data.connectionId).mcp.overview(data.selection)),
  )

export const readMcpBreakdown = createServerFn({ method: "GET" })
  .validator(withConnection.extend({ selection: mcpBreakdownSelection }))
  .handler(({ data }) =>
    attemptMcp(() => clientFor(data.connectionId).mcp.breakdown(data.selection)),
  )

export const readMcpSessions = createServerFn({ method: "GET" })
  .validator(withPage.extend({ selection: mcpSelection }))
  .handler(({ data }) =>
    attemptMcp(() =>
      clientFor(data.connectionId).mcp.sessions({ ...data.selection, ...data.page }),
    ),
  )

export const readMcpSessionEvents = createServerFn({ method: "GET" })
  .validator(withPage.extend({ selection: mcpSessionSelection, sessionId: z.guid() }))
  .handler(({ data }) =>
    attemptMcp(() =>
      clientFor(data.connectionId).mcp.sessionEvents(data.sessionId, {
        ...data.selection,
        ...data.page,
      }),
    ),
  )

export const listCohorts = createServerFn({ method: "GET" })
  .validator(withPage)
  .handler(({ data }) => attempt(() => clientFor(data.connectionId).cohorts.list(data.page)))

export const getCohort = createServerFn({ method: "GET" })
  .validator(withId)
  .handler(({ data }) => attempt(() => clientFor(data.connectionId).cohorts.get(data.id)))

export const createCohort = createServerFn({ method: "POST" })
  .validator(withConnection.extend({ definition: cohortDefinition }))
  .handler(({ data }) =>
    attempt(() => clientFor(data.connectionId).cohorts.create(data.definition)),
  )

export const updateCohort = createServerFn({ method: "POST" })
  .validator(withId.extend({ definition: cohortDefinition }))
  .handler(({ data }) =>
    attempt(() => clientFor(data.connectionId).cohorts.update(data.id, data.definition)),
  )

export const deleteCohort = createServerFn({ method: "POST" })
  .validator(withId)
  .handler(({ data }) => attempt(() => clientFor(data.connectionId).cohorts.delete(data.id)))

export const listCohortMembers = createServerFn({ method: "GET" })
  .validator(withId.extend({ ...dateRange, page: pageSchema.default({}) }))
  .handler(({ data }) =>
    attempt(() =>
      clientFor(data.connectionId).cohorts.members(data.id, { ...range(data), ...data.page }),
    ),
  )

export const replaceCohortMembers = createServerFn({ method: "POST" })
  .validator(withId.extend({ userIds: z.array(z.string()) }))
  .handler(({ data }) =>
    attempt(() => clientFor(data.connectionId).cohorts.replaceMembers(data.id, data.userIds)),
  )

/**
 * Copies a Meibo team into its static cohort, `Meibo team: <handle>` (ADR-17): creates it or
 * replaces its members. The members' subjects never reach the browser.
 */
export const snapshotMeiboTeamCohort = createServerFn({ method: "POST" })
  .validator(withConnection.extend({ team: z.string().regex(/^[a-z]+_[0-9a-z]{1,64}$/) }))
  .handler(({ data }) =>
    attempt(() => snapshotTeamCohort(clientFor(data.connectionId), meiboDirectory(), data.team)),
  )

export const getCohortSize = createServerFn({ method: "GET" })
  .validator(withId.extend(dateRange))
  .handler(({ data }) =>
    attempt(() => clientFor(data.connectionId).cohorts.size(data.id, range(data))),
  )

/** What selects directory rows (kansoku's `/users`); `/users`' search schema maps onto it. */
export const userDirectoryInput = z.object({
  from: calendarDate.optional(),
  to: calendarDate.optional(),
  search: z.string().min(1).max(MAX_USER_SEARCH_LENGTH).optional(),
  order: z.enum(["last_seen", "first_seen"]).optional(),
  traits: z
    .array(metricFilterTerm.refine((term) => term.dimension.startsWith("user:")))
    .max(MAX_USER_TRAIT_FILTERS)
    .optional(),
  cohort: z.object({ id: z.string().min(1), op: z.enum(["eq", "neq"]) }).optional(),
}) satisfies z.ZodType<UserDirectoryInput>

/** The history panel selects up to 20 event names; kansoku itself accepts 100. */
export const MAX_HISTORY_EVENT_NAMES = 20

const withUser = withConnection.extend({ userId: z.string().min(1) })

export const listUsers = createServerFn({ method: "GET" })
  .validator(
    withConnection.extend({
      input: userDirectoryInput,
      page: pageSchema.default({}),
      /** A Meibo team (ADR-17): the page lists only its members' subjects, unpaged. */
      team: z
        .string()
        .regex(/^[a-z]+_[0-9a-z]{1,64}$/)
        .optional(),
    }),
  )
  .handler(({ data }) =>
    attempt(() => {
      const client = clientFor(data.connectionId)
      return data.team === undefined
        ? client.users.list({ ...data.input, ...data.page })
        : listTeamUsers(client, meiboDirectory(), data.input, data.team)
    }),
  )

/** Users whose directory name starts with the search text (ADR-17), beside kansoku's own matches. */
export const listUsersByName = createServerFn({ method: "GET" })
  .validator(withConnection.extend({ input: userDirectoryInput, text: z.string().min(1).max(256) }))
  .handler(({ data }) =>
    attempt(() =>
      usersByName(clientFor(data.connectionId), meiboDirectory(), data.input, data.text),
    ),
  )

export const getUser = createServerFn({ method: "GET" })
  .validator(withUser)
  .handler(({ data }) => attempt(() => clientFor(data.connectionId).users.get(data.userId)))

/** The selection a history and its site list share: a range and event names. */
const userSelection = {
  from: calendarDate.optional(),
  to: calendarDate.optional(),
  eventNames: z
    .array(z.string().regex(CONVERSION_EVENT_NAME))
    .min(1)
    .max(MAX_HISTORY_EVENT_NAMES)
    .optional(),
}

function selectionOf(data: { from?: string; to?: string; eventNames?: string[] }) {
  return {
    ...(data.from === undefined ? {} : { from: data.from }),
    ...(data.to === undefined ? {} : { to: data.to }),
    ...(data.eventNames === undefined ? {} : { eventNames: data.eventNames }),
  }
}

export const listUserEvents = createServerFn({ method: "GET" })
  .validator(
    withUser.extend({
      ...userSelection,
      /** Canonical hosts, ANDed with the event names; the UI selects at most 20 (kansoku 100). */
      hosts: z
        .array(z.string().refine(isCanonicalHost, "not a canonical host"))
        .min(1)
        .max(MAX_HISTORY_SITES)
        .optional(),
      page: pageSchema.default({}),
    }),
  )
  .handler(({ data }) =>
    attempt(() =>
      clientFor(data.connectionId).users.events(data.userId, {
        ...selectionOf(data),
        ...(data.hosts === undefined ? {} : { hosts: data.hosts }),
        ...data.page,
      }),
    ),
  )

/** The sites a user has history on, for the same range and event names as the history. */
export const listUserHosts = createServerFn({ method: "GET" })
  .validator(withUser.extend(userSelection))
  .handler(({ data }) =>
    attempt(() => clientFor(data.connectionId).users.hosts(data.userId, selectionOf(data))),
  )

export const getUserCounts = createServerFn({ method: "GET" })
  .validator(withConnection.extend(dateRange))
  .handler(({ data }) => attempt(() => clientFor(data.connectionId).users.counts(range(data))))

export const listDefinitions = createServerFn({ method: "GET" })
  .validator(withPage)
  .handler(({ data }) => attempt(() => clientFor(data.connectionId).definitions.list(data.page)))

export const getDefinition = createServerFn({ method: "GET" })
  .validator(withId)
  .handler(({ data }) => attempt(() => clientFor(data.connectionId).definitions.get(data.id)))

export const createDefinition = createServerFn({ method: "POST" })
  .validator(withConnection.extend({ definition: customDefinition }))
  .handler(({ data }) =>
    attempt(() => clientFor(data.connectionId).definitions.create(data.definition)),
  )

export const updateDefinition = createServerFn({ method: "POST" })
  .validator(withId.extend({ definition: customDefinition }))
  .handler(({ data }) =>
    attempt(() => clientFor(data.connectionId).definitions.update(data.id, data.definition)),
  )

export const deleteDefinition = createServerFn({ method: "POST" })
  .validator(withId)
  .handler(({ data }) => attempt(() => clientFor(data.connectionId).definitions.delete(data.id)))

/** Saved analyses (kansoku's IR-19, ADR-14): the library behind `/insights`. */
export const listAnalyses = createServerFn({ method: "GET" })
  .validator(withPage.extend({ kind: analysisKind.optional() }))
  .handler(({ data }) =>
    attempt(() =>
      clientFor(data.connectionId).analyses.list(
        data.page,
        data.kind === undefined ? {} : { kind: data.kind },
      ),
    ),
  )

export const getAnalysis = createServerFn({ method: "GET" })
  .validator(withId)
  .handler(({ data }) => attempt(() => clientFor(data.connectionId).analyses.get(data.id)))

export const createAnalysis = createServerFn({ method: "POST" })
  .validator(withConnection.extend({ input: analysisInput }))
  .handler(({ data }) => attempt(() => clientFor(data.connectionId).analyses.create(data.input)))

export const replaceAnalysis = createServerFn({ method: "POST" })
  .validator(withId.extend({ input: analysisInput, revision: z.string().min(1) }))
  .handler(({ data }) =>
    attempt(() =>
      clientFor(data.connectionId).analyses.replace(data.id, data.input, data.revision),
    ),
  )

export const deleteAnalysis = createServerFn({ method: "POST" })
  .validator(withId.extend({ revision: z.string().min(1) }))
  .handler(({ data }) =>
    attempt(() => clientFor(data.connectionId).analyses.delete(data.id, data.revision)),
  )

export const getSchemaCatalog = createServerFn({ method: "GET" })
  .validator(withConnection)
  .handler(({ data }) => attempt(() => clientFor(data.connectionId).schemas.catalog()))

export interface ProbeView {
  state: "ok" | "failed" | "unreachable"
  check: string | null
  failingSince: string | null
}

async function readProbe(run: () => Promise<HealthProbe>): Promise<ProbeView> {
  try {
    const { health } = await run()
    return {
      state: health.status === "ok" ? "ok" : "failed",
      check: health.check,
      failingSince: health.failingSince,
    }
  } catch (error) {
    if (error instanceof KansokuError) {
      return { state: "unreachable", check: error.code, failingSince: null }
    }
    throw error
  }
}

export interface HealthView {
  live: ProbeView
  ready: ProbeView
}

export const getHealth = createServerFn({ method: "GET" })
  .validator(withConnection)
  .handler(({ data }) =>
    attempt(async (): Promise<HealthView> => {
      const { health }: KansokuClient = clientFor(data.connectionId)
      const [live, ready] = await Promise.all([readProbe(health.live), readProbe(health.ready)])
      return { live, ready }
    }),
  )

/** Summaries only: the browser never sees a token. */
export const listConnections = createServerFn({ method: "GET" }).handler((): ConnectionSummary[] =>
  loadConnections().map(toConnectionSummary),
)

export interface ConnectionState {
  all: ConnectionSummary[]
  activeId: string | null
  /** Why no connection is available; names the configuration forms, never a credential. */
  configurationError: string | null
}

function activeFrom(all: ConnectionSummary[], cookie: string | undefined): string | null {
  return all.find((connection) => connection.id === cookie)?.id ?? all[0]?.id ?? null
}

export const getActiveConnectionId = createServerFn({ method: "GET" }).handler(() =>
  activeFrom(loadConnections().map(toConnectionSummary), getCookie(CONNECTION_COOKIE)),
)

/** What the root route needs: a deployment with no configuration renders guidance, not a crash. */
export const getConnectionState = createServerFn({ method: "GET" }).handler((): ConnectionState => {
  try {
    const all = loadConnections().map(toConnectionSummary)
    return {
      all,
      activeId: activeFrom(all, getCookie(CONNECTION_COOKIE)),
      configurationError: null,
    }
  } catch (error) {
    return {
      all: [],
      activeId: null,
      configurationError: error instanceof Error ? error.message : String(error),
    }
  }
})

export const setActiveConnection = createServerFn({ method: "POST" })
  .validator(withConnection)
  .handler(({ data }) =>
    attempt(async () => {
      if (!loadConnections().some((connection) => connection.id === data.connectionId)) {
        throw new KansokuError({
          status: 404,
          code: "unknown_connection",
          title: "Unknown connection",
          detail: `No configured connection has the id "${data.connectionId}".`,
          retryable: false,
        })
      }
      setCookie(CONNECTION_COOKIE, data.connectionId, {
        path: "/",
        maxAge: 31_536_000,
        sameSite: "lax",
      })
    }),
  )
