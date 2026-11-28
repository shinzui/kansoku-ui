import { createServer } from "node:http"

import { METRIC_ROUTES, type MetricRoute, type SavedAnalysis } from "@kansoku-ui/api"

import { AnalysisLibrary } from "./analyses"
import { dispatchMcp, isMcpRoute } from "./mcp"
import { answerMetric } from "./metrics"
import { badRequest, json, Problem, RelayFault } from "./problems"
import { parseQuery, referencedCohorts } from "./query"
import { catalogResponse } from "./schemas"
import { canonicalQuery, fnv1a64, rng } from "./seed"
import { paginate, Store } from "./store"
import {
  directoryPage,
  historyPage,
  hostsOf,
  identifiedActive,
  parseCounts,
  parseDirectory,
  profileOf,
} from "./users"

export interface LoggedRequest {
  at: string
  method: string
  path: string
  /** The query string, `?…` or empty: kansoku's parameters, never a credential. */
  query: string
  hasAuthorization: boolean
  hasApiKey: boolean
}

export interface FakeHandler {
  fetch: (request: Request) => Promise<Response>
  requests: () => LoggedRequest[]
  reset: () => void
}

const METRIC_PATHS = new Map<string, MetricRoute>(
  METRIC_ROUTES.map((route) => [`/metrics/${route}`, route]),
)

function matchId(pattern: string, pathname: string): string | null {
  const [prefix, suffix = ""] = pattern.split("{id}") as [string, string?]
  if (!pathname.startsWith(prefix) || !pathname.endsWith(suffix)) return null
  const id = pathname.slice(prefix.length, pathname.length - suffix.length)
  return id.length > 0 && !id.includes("/") ? id : null
}

function credentialOf(request: Request): string | null {
  const authorization = request.headers.get("authorization")
  if (authorization !== null) {
    const match = /^Bearer\s+(.+)$/i.exec(authorization)
    return match?.[1] ?? ""
  }
  return request.headers.get("x-api-key")
}

function assertServiceToken(request: Request): void {
  const credential = credentialOf(request)
  if (credential?.startsWith("ksk_w_")) {
    throw new Problem(403, "forbidden", "write keys cannot read metrics")
  }
  if (!credential?.startsWith("ksk_s_")) {
    throw new Problem(401, "unauthorized", "missing or unknown credential")
  }
}

async function bodyOf(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    throw badRequest("malformed_request", "the request body is not valid JSON")
  }
}

/** As kansoku answers: the revision is a JSON integer. */
function analysisWire(analysis: SavedAnalysis) {
  return { ...analysis, revision: Number(analysis.revision) }
}

const ALLOWED_METHODS: readonly [string, readonly string[]][] = [
  ["/analyses/{id}", ["GET", "PUT", "DELETE"]],
  ["/cohorts/{id}/members", ["GET", "PUT"]],
  ["/cohorts/{id}/size", ["GET"]],
  ["/cohorts/{id}", ["GET", "PUT", "DELETE"]],
  ["/metric-definitions/{id}", ["GET", "PUT", "DELETE"]],
]

const MEMBER_SIZE_LOW = 8
const MEMBER_SIZE_HIGH = 240

function behaviouralSize(id: string, params: URLSearchParams): number {
  const seed = fnv1a64(canonicalQuery(`cohort:${id}`, params))
  return Math.floor(MEMBER_SIZE_LOW + rng(seed, "size") * (MEMBER_SIZE_HIGH - MEMBER_SIZE_LOW))
}

function rangeOnly(params: URLSearchParams): URLSearchParams {
  const range = new URLSearchParams()
  for (const name of ["from", "to"]) {
    const value = params.get(name)
    if (value === null) throw badRequest("invalid_query_parameter", `${name} is required`)
    range.set(name, value)
  }
  return range
}

const DAY_MS = 86_400_000
const day = (at: number) => new Date(at).toISOString().slice(0, 10)

/** `/users`, `/users/activity-counts`, `/users/{id}` or `/users/{id}/events`, ID decoded. */
function usersRoute(
  pathname: string,
):
  | { kind: "directory" | "counts" }
  | { kind: "profile" | "events" | "hosts"; userId: string }
  | null {
  if (pathname === "/users") return { kind: "directory" }
  if (pathname === "/users/activity-counts") return { kind: "counts" }
  const [empty, users, raw, tail, ...rest] = pathname.split("/")
  if (empty !== "" || users !== "users" || !raw || rest.length > 0) return null
  if (tail !== undefined && tail !== "events" && tail !== "hosts") return null
  let userId: string
  try {
    userId = decodeURIComponent(raw)
  } catch {
    return null
  }
  return { kind: tail === "events" || tail === "hosts" ? tail : "profile", userId }
}

/**
 * The fake as a pure request handler, independent of any HTTP server: `bun run fake` wraps it in
 * `Bun.serve`, and the vitest suite (which executes on Node) calls it directly.
 */
export function createFakeHandler(
  options: {
    unready?: boolean
    now?: () => Date
    failing?: readonly string[]
    /** How many saved analyses the account holds (kansoku's IR-19 allows 1,000). */
    analysisLimit?: number
  } = {},
): FakeHandler {
  const store = new Store({ now: options.now })
  const analyses = new AnalysisLibrary({ now: options.now, limit: options.analysisLimit })
  /**
   * Path prefixes that answer 404 as a kansoku without the resource does, set by
   * `POST /__fake/absent` (for example `{"routes":["/analyses"]}`).
   */
  const absent = new Set<string>()
  const isAbsent = (pathname: string) =>
    [...absent].some((route) => pathname === route || pathname.startsWith(`${route}/`))
  /**
   * Query parameters every metric route refuses as a kansoku that predates them does, in
   * kansoku's own words, set by `POST /__fake/unsupported` (for example `{"parameters":["period"]}`).
   */
  const unsupported = new Set<string>()
  const clock = options.now ?? (() => new Date())
  const log: LoggedRequest[] = []
  let ready = !options.unready
  /** Metric routes that answer `query_resource_limit`, to test one failing tile among many. */
  const failing = new Set<string>(options.failing)
  let failingSince = (options.now ?? (() => new Date()))().toISOString()

  function health(probeReady: boolean): Response {
    return probeReady
      ? json({ status: "ok", check: "all", failingSince: null })
      : json(
          {
            status: "failed",
            check: "clickhouse_query_reachable",
            failingSince,
          },
          503,
        )
  }

  /** The users resource (kansoku's IR-17), over the deterministic population in `users.ts`. */
  function dispatchUsers(route: NonNullable<ReturnType<typeof usersRoute>>, url: URL): Response {
    const params = url.searchParams
    const now = clock()
    switch (route.kind) {
      case "directory": {
        const selection = parseDirectory(params)
        let members: Set<string> | null = null
        if (selection.cohort) {
          const { id } = selection.cohort
          store.getCohort(id)
          // Behavioural windows anchor to `to`, or to the next UTC midnight without a range.
          const to = selection.range?.to ?? (Math.floor(now.getTime() / DAY_MS) + 1) * DAY_MS
          const from = selection.range?.from ?? to - 30 * DAY_MS
          const range = new URLSearchParams({ from: day(from), to: day(to) })
          members = new Set(store.membersOf(id, behaviouralSize(id, range)))
        }
        return json(directoryPage(now, params, selection, members))
      }
      case "counts": {
        const range = parseCounts(params)
        const total = new URLSearchParams({
          from: day(range.from),
          to: day(range.to),
          timeGrain: "none",
        })
        if (params.get("includeBots") === "true") total.set("includeBots", "true")
        const answer = answerMetric(parseQuery("users", total), (name) =>
          store.findDefinitionByName(name),
        )
        const everyone = answer.points[0]?.value ?? 0
        const identified = identifiedActive(now, range)
        // The rest of `/metrics/users`' answer is anonymous, so the two always add up to it.
        return json({ identified, anonymous: Math.max(0, Math.round(everyone) - identified) })
      }
      case "profile":
        return json(profileOf(now, route.userId, params))
      case "events":
        return json(historyPage(now, route.userId, params))
      case "hosts":
        return json(hostsOf(now, route.userId, params))
    }
  }

  function dispatchResource(request: Request, url: URL): Promise<Response> | Response | null {
    const { pathname, searchParams } = url
    const { method } = request
    if (pathname === "/cohorts") {
      if (method === "GET") return json(store.listCohorts(searchParams))
      if (method === "POST") return bodyOf(request).then((body) => json(store.createCohort(body)))
      throw new Problem(405, "method_not_allowed", `${method} ${pathname}`)
    }
    if (pathname === "/analyses") {
      if (method === "GET") {
        const page = analyses.list(searchParams)
        return json({
          ...page,
          edges: page.edges.map((edge) => ({ ...edge, node: analysisWire(edge.node) })),
        })
      }
      if (method === "POST") {
        return bodyOf(request).then((body) => json(analysisWire(analyses.create(body))))
      }
      throw new Problem(405, "method_not_allowed", `${method} ${pathname}`)
    }
    if (pathname === "/metric-definitions") {
      if (method === "GET") return json(store.listDefinitions(searchParams))
      if (method === "POST") {
        return bodyOf(request).then((body) => json(store.createDefinition(body)))
      }
      throw new Problem(405, "method_not_allowed", `${method} ${pathname}`)
    }
    for (const [pattern, methods] of ALLOWED_METHODS) {
      const id = matchId(pattern, pathname)
      if (id === null) continue
      if (!methods.includes(method)) {
        throw new Problem(405, "method_not_allowed", `${method} ${pathname}`)
      }
      return dispatchById(pattern, id, request, searchParams)
    }
    return null
  }

  function dispatchById(
    pattern: string,
    id: string,
    request: Request,
    params: URLSearchParams,
  ): Promise<Response> | Response {
    const { method } = request
    switch (pattern) {
      case "/analyses/{id}":
        if (method === "GET") return json(analysisWire(analyses.get(id)))
        if (method === "PUT") {
          return bodyOf(request).then((body) => json(analysisWire(analyses.replace(id, body))))
        }
        analyses.delete(id, params)
        return json(true)
      case "/cohorts/{id}/members": {
        if (method === "PUT") {
          return bodyOf(request).then((body) => json(store.replaceMembers(id, body)))
        }
        const range = rangeOnly(params)
        const rows = store.membersOf(id, behaviouralSize(id, range))
        return json(paginate(rows, params, "m", (row) => row))
      }
      case "/cohorts/{id}/size": {
        const range = rangeOnly(params)
        return json({ size: store.membersOf(id, behaviouralSize(id, range)).length })
      }
      case "/cohorts/{id}":
        if (method === "GET") return json(store.getCohort(id))
        if (method === "PUT") {
          return bodyOf(request).then((body) => json(store.updateCohort(id, body)))
        }
        store.deleteCohort(id)
        return json(true)
      default:
        if (method === "GET") return json(store.getDefinition(id))
        if (method === "PUT") {
          return bodyOf(request).then((body) => json(store.updateDefinition(id, body)))
        }
        store.deleteDefinition(id)
        return json(true)
    }
  }

  async function dispatch(request: Request, url: URL): Promise<Response> {
    const { pathname } = url
    const { method } = request

    if (pathname === "/health/live") return health(true)
    if (pathname === "/health/ready") return health(ready)
    if (pathname === "/__fake/requests") return json(log)
    if (pathname === "/__fake/reset" && method === "POST") {
      log.length = 0
      store.reset()
      analyses.clear()
      failing.clear()
      absent.clear()
      unsupported.clear()
      ready = !options.unready
      return json({ reset: true })
    }
    if (pathname === "/__fake/absent" && method === "POST") {
      const body = (await bodyOf(request)) as { routes?: unknown }
      absent.clear()
      if (Array.isArray(body.routes)) {
        for (const route of body.routes) absent.add(String(route))
      }
      return json({ absent: [...absent] })
    }
    if (isAbsent(pathname)) throw new Problem(404, "not_found", `no route ${pathname}`)
    if (pathname === "/__fake/fail" && method === "POST") {
      const body = (await bodyOf(request)) as { routes?: unknown }
      failing.clear()
      if (Array.isArray(body.routes)) {
        for (const route of body.routes) failing.add(String(route))
      }
      return json({ failing: [...failing] })
    }
    if (pathname === "/__fake/unsupported" && method === "POST") {
      const body = (await bodyOf(request)) as { parameters?: unknown }
      unsupported.clear()
      if (Array.isArray(body.parameters)) {
        for (const name of body.parameters) unsupported.add(String(name))
      }
      return json({ unsupported: [...unsupported] })
    }
    if (pathname === "/__fake/health" && method === "POST") {
      const body = (await bodyOf(request)) as { ready?: unknown }
      if (ready && body.ready === false) failingSince = new Date().toISOString()
      ready = body.ready !== false
      return json({ ready })
    }
    if (pathname === "/v1/schemas") {
      if (method !== "GET") throw new Problem(405, "method_not_allowed", `${method} ${pathname}`)
      return catalogResponse()
    }
    if (pathname === "/v1/events" || pathname === "/v1/batch" || pathname === "/v1/beacon") {
      if (method !== "POST") throw new Problem(405, "method_not_allowed", `${method} ${pathname}`)
      const body = pathname === "/v1/events" ? { accepted: 1, eventId: "fake" } : undefined
      return json(body ?? { accepted: 1, rejected: [] }, 202)
    }

    const route = METRIC_PATHS.get(pathname)
    if (route) {
      if (method !== "GET") throw new Problem(405, "method_not_allowed", `${method} ${pathname}`)
      assertServiceToken(request)
      if (failing.has(route)) {
        throw badRequest("query_resource_limit", "the query exceeded its execution budget")
      }
      const refused = [...url.searchParams.keys()].find((name) => unsupported.has(name))
      if (refused) {
        throw badRequest("unsupported_query_parameter", `unsupported query parameter: ${refused}`)
      }
      const query = parseQuery(route, url.searchParams)
      for (const id of referencedCohorts(query)) store.getCohort(id)
      const members = (id: string) =>
        new Set(store.membersOf(id, behaviouralSize(id, rangeOnly(url.searchParams))))
      return json(
        answerMetric(query, (name) => store.findDefinitionByName(name), {
          now: clock(),
          cohortMembers: members,
        }),
      )
    }

    if (isMcpRoute(pathname)) {
      if (method !== "GET") throw new Problem(405, "method_not_allowed", `${method} ${pathname}`)
      assertServiceToken(request)
      if (failing.has(pathname)) {
        throw new Problem(503, "clickhouse_unavailable", "MCP query is unavailable.", true)
      }
      return dispatchMcp(pathname, url.searchParams, clock(), credentialOf(request))
    }

    const users = usersRoute(pathname)
    if (users) {
      if (method !== "GET") throw new Problem(405, "method_not_allowed", `${method} ${pathname}`)
      assertServiceToken(request)
      return dispatchUsers(users, url)
    }

    const known =
      pathname === "/analyses" ||
      pathname === "/cohorts" ||
      pathname === "/metric-definitions" ||
      ALLOWED_METHODS.some(([pattern]) => matchId(pattern, pathname) !== null)
    if (known) {
      assertServiceToken(request)
      const response = dispatchResource(request, url)
      if (response) return await response
    }
    throw new Problem(404, "not_found", `no route ${pathname}`)
  }

  return {
    requests: () => [...log],
    reset: () => {
      log.length = 0
      store.reset()
      analyses.clear()
      absent.clear()
      unsupported.clear()
      ready = !options.unready
    },
    fetch: async (request) => {
      const url = new URL(request.url)
      if (!url.pathname.startsWith("/__fake/")) {
        log.push({
          at: new Date().toISOString(),
          method: request.method,
          path: url.pathname,
          query: url.search,
          hasAuthorization: request.headers.has("authorization"),
          hasApiKey: request.headers.has("x-api-key"),
        })
      }
      try {
        return await dispatch(request, url)
      } catch (error) {
        if (error instanceof Problem || error instanceof RelayFault) return error.toResponse()
        throw error
      }
    },
  }
}

export interface RunningFake {
  url: string
  stop: () => void | Promise<void>
  requests: () => LoggedRequest[]
}

export interface StartFakeOptions {
  port?: number
  hostname?: string
  /** Print one line per request; the token value is never available to it. */
  logRequests?: boolean
  unready?: boolean
  failing?: readonly string[]
  /** Pin the clock, so generated fixtures are byte-identical across runs. */
  now?: () => Date
}

/** What this needs of `Bun.serve`, so consumers of the package need no Bun type definitions. */
interface BunServe {
  serve: (options: {
    hostname: string
    port: number
    fetch: (request: Request) => Promise<Response>
  }) => { port?: number; stop: (force: boolean) => unknown }
}

function describeAuth(request: Request): string {
  if (request.headers.has("authorization")) return "bearer"
  return request.headers.has("x-api-key") ? "api-key" : "none"
}

/** Starts the fake over HTTP: `Bun.serve` under bun, `node:http` under Node (Playwright, scripts). */
export async function startFake({
  port = 8090,
  hostname = "127.0.0.1",
  logRequests = false,
  unready = false,
  failing = [],
  now,
}: StartFakeOptions = {}): Promise<RunningFake> {
  const handler = createFakeHandler({
    unready,
    failing,
    ...(now ? { now } : {}),
  })
  const fetchLogged = (request: Request) => {
    if (logRequests) {
      const { pathname } = new URL(request.url)
      console.log(`${request.method} ${pathname} auth=${describeAuth(request)}`)
    }
    return handler.fetch(request)
  }

  const { Bun: bun } = globalThis as unknown as { Bun?: BunServe }
  if (bun) {
    const server = bun.serve({ hostname, port, fetch: fetchLogged })
    return {
      url: `http://${hostname}:${server.port}`,
      stop: () => {
        server.stop(true)
      },
      requests: handler.requests,
    }
  }

  const server = createServer(async (incoming, outgoing) => {
    const chunks: Buffer[] = []
    for await (const chunk of incoming) chunks.push(chunk as Buffer)
    const body = Buffer.concat(chunks)
    const headers = new Headers()
    for (const [name, value] of Object.entries(incoming.headers)) {
      if (typeof value === "string") headers.set(name, value)
    }
    const response = await fetchLogged(
      new Request(`http://${hostname}${incoming.url ?? "/"}`, {
        method: incoming.method ?? "GET",
        headers,
        ...(body.length > 0 ? { body } : {}),
      }),
    )
    outgoing.writeHead(response.status, Object.fromEntries(response.headers))
    outgoing.end(Buffer.from(await response.arrayBuffer()))
  })
  await new Promise<void>((resolve) => {
    server.listen(port, hostname, resolve)
  })
  const address = server.address()
  const boundPort = typeof address === "object" && address ? address.port : port
  return {
    url: `http://${hostname}:${boundPort}`,
    stop: () => {
      server.close()
    },
    requests: handler.requests,
  }
}
