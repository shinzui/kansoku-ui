import { parseDate } from "@internationalized/date"
import {
  customDefinition,
  fromSearch,
  type HealthProbe,
  type KansokuClient,
  KansokuError,
  metricQuerySearchSchema,
  cohortDefinition,
} from "@kansoku-ui/api"
import {
  type ConnectionSummary,
  loadConnections,
  toConnectionSummary,
} from "@kansoku-ui/api/server"
import { createServerFn } from "@tanstack/react-start"
import { getCookie, setCookie } from "@tanstack/react-start/server"
import { z } from "zod"

import { attempt, clientFor } from "./kansoku.server"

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

export const getCohortSize = createServerFn({ method: "GET" })
  .validator(withId.extend(dateRange))
  .handler(({ data }) =>
    attempt(() => clientFor(data.connectionId).cohorts.size(data.id, range(data))),
  )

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
