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
