import {
  mcpBreakdown,
  mcpBreakdownBy,
  mcpLabel,
  type McpObservation,
  mcpObservationPage,
  mcpOverview,
  mcpSelection,
  type McpSession,
  mcpSessionPage,
  type McpSummary,
} from "@kansoku-ui/api"

import { badRequest, json, Problem, RelayFault } from "./problems"
import { paginate } from "./store"

const DAY_MS = 86_400_000
const date = (stamp: number) => new Date(stamp).toISOString().slice(0, 10)
const fixtureId = (n: number) => `c0decafe-0000-4000-8000-${String(n).padStart(12, "0")}`
type Fact = McpObservation & { server: string; sessionId?: string; userId?: string }

function fixture(now: Date, selectedServer?: string): Fact[] {
  const yesterday = date(now.valueOf() - DAY_MS)
  const previous = date(now.valueOf() - 2 * DAY_MS)
  const accountUser = "demo-identified"
  const events: Fact[] = [
    {
      eventId: fixtureId(1),
      server: "docs",
      sessionId: fixtureId(10),
      eventName: "mcp_tool_call",
      occurredAt: previous + "T23:59:59.000Z",
      userId: accountUser,
      toolName: "search",
      outcome: "success",
      durationMs: 100,
      clientName: "Terminal",
      model: "reference",
    },
    {
      eventId: fixtureId(2),
      server: "docs",
      sessionId: fixtureId(10),
      eventName: "mcp_tool_call",
      occurredAt: yesterday + "T00:00:01.000Z",
      userId: accountUser,
      toolName: "search",
      outcome: "tool_error",
      durationMs: 300,
      clientName: "Terminal",
      intentTag: "lookup",
    },
    {
      eventId: fixtureId(3),
      server: "docs",
      sessionId: fixtureId(11),
      eventName: "mcp_tool_call",
      occurredAt: yesterday + "T00:00:01.000Z",
      toolName: "search",
      outcome: "success",
      durationMs: 500,
    },
    {
      eventId: fixtureId(4),
      server: "docs",
      eventName: "mcp_tool_call",
      occurredAt: yesterday + "T01:00:00.000Z",
      toolName: "search",
      outcome: "success",
      durationMs: 700,
    },
    {
      eventId: fixtureId(5),
      server: "docs",
      sessionId: fixtureId(10),
      eventName: "mcp_tools_list",
      occurredAt: previous + "T23:59:59.000Z",
      toolCount: 2,
    },
    {
      eventId: fixtureId(6),
      server: "docs",
      eventName: "mcp_unknown_tool",
      occurredAt: yesterday + "T02:00:00.000Z",
    },
    {
      eventId: fixtureId(7),
      server: "docs",
      eventName: "mcp_missing_capability",
      occurredAt: yesterday + "T03:00:00.000Z",
      capabilityTag: "export",
    },
    {
      eventId: fixtureId(8),
      server: "docs",
      sessionId: fixtureId(10),
      eventName: "mcp_initialize",
      occurredAt: previous + "T23:59:58.000Z",
      protocolVersion: "2025-11-25",
    },
  ]
  if (selectedServer === "stateless") {
    return [{ ...events[3]!, eventId: fixtureId(9), server: "stateless" }]
  }
  if (selectedServer === "busy") {
    const example = events[2]!
    return Array.from({ length: 1001 }, (_, n) => ({
      ...example,
      eventId: fixtureId(100 + n),
      sessionId: fixtureId(1200 + n),
      server: "busy",
      toolName: `tool-${n}`,
    }))
  }
  return events
}

const isCall = (row: Fact) => row.eventName === "mcp_tool_call"
const isFailure = (row: Fact) => isCall(row) && row.outcome !== "success"

function callStats(rows: readonly Fact[]) {
  const durations = rows
    .flatMap((row) => (row.durationMs === undefined ? [] : [row.durationMs]))
    .toSorted((a, b) => a - b)
  const percentile = (value: number) => {
    if (!durations.length) return null
    const index = value * (durations.length - 1)
    const lo = durations[Math.floor(index)]!
    const hi = durations[Math.ceil(index)]!
    return lo + (index % 1) * (hi - lo)
  }
  const failedCalls = rows.filter(isFailure).length
  return {
    failedCalls,
    failureRate: rows.length ? failedCalls / rows.length : null,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
  }
}

function summarize(rows: readonly Fact[]): McpSummary {
  const calls = rows.filter(isCall)
  const linked = calls.filter((row) => row.sessionId)
  const countKind = (eventName: Fact["eventName"]) =>
    rows.filter((row) => row.eventName === eventName).length
  return {
    calls: calls.length,
    ...callStats(calls),
    linkedCalls: linked.length,
    observedSessions: new Set(linked.map((row) => JSON.stringify([row.server, row.sessionId])))
      .size,
    identifiedUsers: new Set(calls.flatMap((row) => (row.userId ? [row.userId] : []))).size,
    initializations: countKind("mcp_initialize"),
    listResponses: countKind("mcp_tools_list"),
    unknownToolRequests: countKind("mcp_unknown_tool"),
    missingCapabilities: countKind("mcp_missing_capability"),
  }
}

const SESSION_EVENTS_ROUTE = /^\/mcp\/sessions\/([^/]+)\/events$/
export function isMcpRoute(path: string): boolean {
  return (
    ["/mcp/overview", "/mcp/breakdown", "/mcp/sessions"].includes(path) ||
    SESSION_EVENTS_ROUTE.test(path)
  )
}

function sessionPage(rows: Fact[], params: URLSearchParams, scope: string) {
  const grouped = new Map<string, Fact[]>()
  for (const row of rows) {
    if (!row.sessionId) continue
    const key = JSON.stringify([row.server, row.sessionId])
    const group = grouped.get(key) ?? []
    group.push(row)
    grouped.set(key, group)
  }
  const nodes: McpSession[] = []
  for (const facts of grouped.values()) {
    const calls = facts.filter(isCall).length
    if (!calls) continue
    const first = facts[0]!
    nodes.push({
      server: first.server,
      sessionId: first.sessionId!,
      firstObservedAt: first.occurredAt,
      lastObservedAt: facts.at(-1)!.occurredAt,
      calls,
      failedCalls: facts.filter(isFailure).length,
    })
  }
  nodes.sort(
    (a, b) =>
      b.lastObservedAt.localeCompare(a.lastObservedAt) ||
      a.server.localeCompare(b.server) ||
      a.sessionId.localeCompare(b.sessionId),
  )
  const keys = new Map(nodes.map((node, index) => [node, String(index).padStart(8, "0")]))
  return mcpSessionPage.parse(paginate(nodes, params, scope, (row) => keys.get(row)!))
}

export function dispatchMcp(
  path: string,
  params: URLSearchParams,
  now: Date,
  account: string | null,
): Response {
  const detail = SESSION_EVENTS_ROUTE.exec(path)?.[1]
  const page = detail !== undefined || path === "/mcp/sessions"
  const breakdown = path === "/mcp/breakdown"
  const allowed = [
    "from",
    "to",
    "server",
    ...(page ? ["first", "last", "after", "before"] : []),
    ...(breakdown ? ["by", "tool"] : []),
  ]
  for (const key of params.keys()) {
    if (!allowed.includes(key) || params.getAll(key).length !== 1) {
      throw badRequest("invalid_query_parameter", "Use the documented MCP query parameters once.")
    }
  }
  const parsed = mcpSelection.safeParse(Object.fromEntries(params))
  const selection = parsed.data
  if (!parsed.success || !selection)
    throw badRequest("invalid_mcp_query", "Choose a UTC range and server label.")
  const { from, to, server } = selection
  const start = Date.parse(from)
  const span = (Date.parse(to) - start) / DAY_MS
  if (span < 1 || span > 366) throw badRequest("invalid_mcp_query", "Choose 1–366 UTC days.")
  const rows = (account === "ksk_s_mcp_empty" ? [] : fixture(now, server))
    .filter(
      (row) =>
        row.occurredAt.slice(0, 10) >= from &&
        row.occurredAt.slice(0, 10) < to &&
        (!server || row.server === server),
    )
    .toSorted(
      (a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.eventId.localeCompare(b.eventId),
    )

  if (path === "/mcp/overview") {
    return json(
      mcpOverview.parse({
        totals: summarize(rows),
        days: Array.from({ length: span }, (_, index) => {
          const day = date(start + index * DAY_MS)
          return { day, ...summarize(rows.filter((row) => row.occurredAt.startsWith(day))) }
        }),
      }),
    )
  }

  if (breakdown) {
    const by = mcpBreakdownBy.safeParse(params.get("by"))
    const tool = params.get("tool")
    if (
      !by.success ||
      (tool !== null && (!mcpLabel.safeParse(tool).success || by.data === "capabilityTag"))
    ) {
      throw badRequest("invalid_mcp_query", "Choose a compatible breakdown and tool.")
    }
    const labelOf = {
      server: "server",
      tool: "toolName",
      client: "clientName",
      model: "model",
      outcome: "outcome",
      errorKind: "errorKind",
      intentTag: "intentTag",
      capabilityTag: "capabilityTag",
    } as const
    const categories = new Map<string, Fact[]>()
    for (const row of rows) {
      if (by.data === "capabilityTag" ? row.eventName !== "mcp_missing_capability" : !isCall(row))
        continue
      if ((by.data === "errorKind" && !isFailure(row)) || (tool !== null && row.toolName !== tool))
        continue
      const key = JSON.stringify([
        by.data === "tool" ? row.server : null,
        row[labelOf[by.data]] ?? null,
      ])
      const members = categories.get(key) ?? []
      members.push(row)
      categories.set(key, members)
    }
    if (categories.size > 1000)
      throw badRequest("mcp_breakdown_too_large", "Narrow the date range, server or tool.")
    const groups = Array.from(categories, ([key, facts]) => {
      const [groupServer, label] = JSON.parse(key) as [string | null, string | null]
      const stats = callStats(facts)
      return {
        label,
        server: groupServer ?? undefined,
        count: facts.length,
        ...(by.data === "capabilityTag"
          ? {}
          : {
              ...stats,
              failureRate: stats.failureRate ?? undefined,
              p50Ms: stats.p50Ms ?? undefined,
              p95Ms: stats.p95Ms ?? undefined,
            }),
      }
    }).toSorted(
      (a, b) =>
        b.count - a.count ||
        Number(a.label === null) - Number(b.label === null) ||
        (a.server ?? "").localeCompare(b.server ?? "") ||
        (a.label ?? "").localeCompare(b.label ?? ""),
    )
    return json(mcpBreakdown.parse({ by: by.data, groups }))
  }

  for (const arg of ["first", "last"]) {
    if (params.get(arg) === "0")
      throw new RelayFault("invalid_page_size", "page size must be at least one", arg)
  }
  const accountScope = account === "ksk_s_mcp_empty" ? "empty" : "default"
  const scope = JSON.stringify(["mcp", accountScope, from, to, server, detail])
  if (detail) {
    if (!server) throw badRequest("invalid_mcp_query", "Select the session's server.")
    const timeline = rows.filter((row) => row.sessionId === detail)
    if (!timeline.some(isCall))
      throw new Problem(
        404,
        "mcp_session_not_found",
        "MCP session was not observed in this selection.",
      )
    return json(
      mcpObservationPage.parse(
        paginate(timeline, params, scope, (row) => row.occurredAt + row.eventId),
      ),
    )
  }
  return json(sessionPage(rows, params, scope))
}
