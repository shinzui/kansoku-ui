import { createKansokuClient, type KansokuClient, KansokuError } from "@kansoku-ui/api"
import { loadConnections, resolveConnection } from "@kansoku-ui/api/server"

import type { KansokuResult } from "@/lib/result"

/**
 * The one place a service token meets a client. The `.server.ts` suffix makes Start refuse to
 * bundle this module for the browser.
 */
export function clientFor(connectionId: string): KansokuClient {
  const { baseUrl, token } = resolveConnection(loadConnections(), connectionId)
  return createKansokuClient({ baseUrl, token })
}

function toKansokuError(error: unknown): KansokuError {
  if (error instanceof KansokuError) return error
  return new KansokuError({
    status: 500,
    code: "server_error",
    title: "Server error",
    detail: error instanceof Error ? error.message : String(error),
    retryable: false,
  })
}

/** Runs a handler body, turning any failure into the serializable result union. */
export async function attempt<Data>(run: () => Promise<Data>): Promise<KansokuResult<Data>> {
  try {
    return { ok: true, data: await run() }
  } catch (error) {
    return { ok: false, error: toKansokuError(error).toJSON() }
  }
}

const mcpPublicCodes = new Set([
  "mcp_breakdown_too_large",
  "mcp_session_not_found",
  "invalid_cursor",
  "unknown_connection",
  "clickhouse_unavailable",
  "maintenance_unavailable",
])

/** A faulty or older backend can return arbitrary diagnostics. Cross the browser boundary with
 * only a known code and the status needed for the report's recovery states. */
export async function attemptMcp<Data>(run: () => Promise<Data>): Promise<KansokuResult<Data>> {
  const result = await attempt(run)
  if (result.ok) return result
  const { status, code, retryable } = result.error
  return {
    ok: false,
    error: {
      kind: "kansoku",
      status,
      code: mcpPublicCodes.has(code) ? code : "mcp_request_failed",
      retryable,
      title: "MCP report request failed",
      detail: "The connection could not load this MCP report selection.",
    },
  }
}
