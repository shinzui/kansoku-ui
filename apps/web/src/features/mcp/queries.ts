import type {
  McpBreakdownSelection,
  McpSelection,
  McpSessionSelection,
  PageArgs,
} from "@kansoku-ui/api"
import { queryOptions } from "@tanstack/react-query"

import { unwrap } from "@/lib/result"
import {
  readMcpBreakdown,
  readMcpOverview,
  readMcpSessionEvents,
  readMcpSessions,
} from "@/server/kansoku"

export const mcpOverviewQuery = (connectionId: string, selection: McpSelection) =>
  queryOptions({
    queryKey: ["mcp", connectionId, "overview", selection],
    queryFn: async () => unwrap(await readMcpOverview({ data: { connectionId, selection } })),
    retry: false,
  })

export const mcpBreakdownQuery = (connectionId: string, selection: McpBreakdownSelection) =>
  queryOptions({
    queryKey: ["mcp", connectionId, "breakdown", selection],
    queryFn: async () => unwrap(await readMcpBreakdown({ data: { connectionId, selection } })),
    retry: false,
  })

export const mcpSessionsQuery = (connectionId: string, selection: McpSelection, page: PageArgs) =>
  queryOptions({
    queryKey: ["mcp", connectionId, "sessions", selection, page],
    queryFn: async () => unwrap(await readMcpSessions({ data: { connectionId, selection, page } })),
    retry: false,
  })

export const mcpEventsQuery = (
  connectionId: string,
  sessionId: string,
  selection: McpSessionSelection,
  page: PageArgs,
) =>
  queryOptions({
    queryKey: ["mcp", connectionId, "timeline", sessionId, selection, page],
    queryFn: async () =>
      unwrap(await readMcpSessionEvents({ data: { connectionId, sessionId, selection, page } })),
    retry: false,
  })
