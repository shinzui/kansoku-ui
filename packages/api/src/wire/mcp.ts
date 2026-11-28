import { z } from "zod"

import { connectionOf } from "./relay"

// mori://shinzui/kansoku (docs/api/openapi.json at the accepted read contract;
// artifact-level URI pending).
export const mcpLabel = z.string().regex(/^[A-Za-z0-9_.-]{1,128}$/)
export const mcpSelection = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  server: mcpLabel.optional(),
})
export type McpSelection = z.infer<typeof mcpSelection>

const count = z.number().int().nonnegative()
const rate = z.number().min(0).max(1)
const latency = z.number().min(0).max(86_400_000)

const summary = z.object({
  calls: count,
  failedCalls: count,
  failureRate: rate.nullable(),
  p50Ms: latency.nullable(),
  p95Ms: latency.nullable(),
  linkedCalls: count,
  observedSessions: count,
  identifiedUsers: count,
  initializations: count,
  listResponses: count,
  unknownToolRequests: count,
  missingCapabilities: count,
})
export type McpSummary = z.infer<typeof summary>

export const mcpOverview = z.object({
  totals: summary,
  days: z.array(summary.extend({ day: z.iso.date() })).max(366),
})
export type McpOverview = z.infer<typeof mcpOverview>

export const mcpBreakdownBy = z.enum([
  "server",
  "tool",
  "client",
  "model",
  "outcome",
  "errorKind",
  "intentTag",
  "capabilityTag",
])
export type McpBreakdownBy = z.infer<typeof mcpBreakdownBy>
export const mcpBreakdownSelection = mcpSelection.extend({
  by: mcpBreakdownBy,
  tool: mcpLabel.optional(),
})
export type McpBreakdownSelection = z.infer<typeof mcpBreakdownSelection>

export const mcpBreakdown = z.object({
  by: mcpBreakdownBy,
  groups: z
    .array(
      z.object({
        label: z.string().nullable(),
        server: mcpLabel.optional(),
        count,
        failedCalls: count.optional(),
        failureRate: rate.optional(),
        p50Ms: latency.optional(),
        p95Ms: latency.optional(),
      }),
    )
    .max(1000),
})
export type McpBreakdown = z.infer<typeof mcpBreakdown>

export const mcpSession = z.object({
  server: mcpLabel,
  sessionId: z.guid(),
  firstObservedAt: z.iso.datetime(),
  lastObservedAt: z.iso.datetime(),
  calls: count,
  failedCalls: count,
})
export type McpSession = z.infer<typeof mcpSession>
export const mcpSessionPage = connectionOf(mcpSession)
export const mcpSessionSelection = mcpSelection.extend({ server: mcpLabel })
export type McpSessionSelection = z.infer<typeof mcpSessionSelection>

export const mcpObservation = z.object({
  eventId: z.guid(),
  eventName: z.enum([
    "mcp_tool_call",
    "mcp_initialize",
    "mcp_tools_list",
    "mcp_unknown_tool",
    "mcp_missing_capability",
  ]),
  occurredAt: z.iso.datetime(),
  toolName: mcpLabel.optional(),
  durationMs: latency.optional(),
  outcome: z.enum(["success", "tool_error", "protocol_error", "cancelled"]).optional(),
  errorKind: z
    .enum(["validation", "permission", "timeout", "rate_limited", "cancelled", "internal", "other"])
    .optional(),
  clientName: mcpLabel.optional(),
  clientVersion: mcpLabel.optional(),
  serverVersion: mcpLabel.optional(),
  protocolVersion: mcpLabel.optional(),
  model: mcpLabel.optional(),
  intentTag: mcpLabel.optional(),
  capabilityTag: mcpLabel.optional(),
  toolCount: count.max(65_535).optional(),
})
export type McpObservation = z.infer<typeof mcpObservation>
export const mcpObservationPage = connectionOf(mcpObservation)
