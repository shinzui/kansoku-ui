import { readFileSync } from "node:fs"

import { z } from "zod"

import { KansokuError } from "../errors"

const connectionSchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]{0,63}$/, "must be lowercase letters, digits, and dashes"),
  name: z.string().min(1),
  baseUrl: z.string().refine((text) => {
    try {
      const url = new URL(text)
      return (
        (url.protocol === "http:" || url.protocol === "https:") &&
        url.pathname.replace(/\/+$/, "") === "" &&
        url.search === "" &&
        url.hash === ""
      )
    } catch {
      return false
    }
  }, "must be an http or https URL without a path"),
  token: z.string().min(1),
})

/** A named kansoku account. The token is server configuration; it never reaches a browser. */
export type Connection = z.infer<typeof connectionSchema>

/** All the browser ever sees of a connection. */
export interface ConnectionSummary {
  id: string
  name: string
  host: string
}

const CONFIGURATION_FORMS =
  "set KANSOKU_CONNECTIONS (a JSON array of {id, name, baseUrl, token}), " +
  "KANSOKU_CONNECTIONS_FILE (a path to a JSON file of the same shape), or " +
  "KANSOKU_BASE_URL with KANSOKU_SERVICE_TOKEN"

function parseConnections(text: string, source: string): Connection[] {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`${source} is not valid JSON`)
  }
  const parsed = z.array(connectionSchema).min(1).safeParse(json)
  if (!parsed.success) {
    // Never echo the input: a malformed entry can still hold a token.
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ")
    throw new Error(`${source} is malformed: ${details}`)
  }
  const seen = new Set<string>()
  for (const { id } of parsed.data) {
    if (seen.has(id)) throw new Error(`${source} declares the connection id "${id}" twice`)
    seen.add(id)
  }
  return parsed.data
}

/**
 * Reads the configured connections. Call it per request inside a server handler, never at module
 * scope: it is a cheap parse, and the environment is only meaningful at request time.
 */
export function loadConnections(env: NodeJS.ProcessEnv = process.env): Connection[] {
  if (env.KANSOKU_CONNECTIONS) {
    return parseConnections(env.KANSOKU_CONNECTIONS, "KANSOKU_CONNECTIONS")
  }
  if (env.KANSOKU_CONNECTIONS_FILE) {
    const path = env.KANSOKU_CONNECTIONS_FILE
    return parseConnections(readFileSync(path, "utf8"), `KANSOKU_CONNECTIONS_FILE (${path})`)
  }
  if (env.KANSOKU_BASE_URL && env.KANSOKU_SERVICE_TOKEN) {
    const single = {
      id: "default",
      name: "Default",
      baseUrl: env.KANSOKU_BASE_URL,
      token: env.KANSOKU_SERVICE_TOKEN,
    }
    return parseConnections(JSON.stringify([single]), "KANSOKU_BASE_URL")
  }
  throw new Error(`No kansoku connection is configured: ${CONFIGURATION_FORMS}`)
}

export function resolveConnection(connections: readonly Connection[], id: string): Connection {
  const connection = connections.find((candidate) => candidate.id === id)
  if (!connection) {
    throw new KansokuError({
      status: 404,
      code: "unknown_connection",
      title: "Unknown connection",
      detail: `No configured connection has the id "${id}".`,
      retryable: false,
    })
  }
  return connection
}

export function toConnectionSummary({ id, name, baseUrl }: Connection): ConnectionSummary {
  return { id, name, host: new URL(baseUrl).host }
}
