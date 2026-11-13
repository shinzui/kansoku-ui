import { z } from "zod"

import type { ProblemDetails, RelayPageError } from "./wire/problem"

/** The serializable form that crosses the server-function boundary. */
export const serializedKansokuError = z.object({
  kind: z.literal("kansoku"),
  status: z.number(),
  code: z.string(),
  title: z.string(),
  detail: z.string(),
  retryable: z.boolean(),
  parameter: z.string().optional(),
  resource: z.string().optional(),
})
export type SerializedKansokuError = z.infer<typeof serializedKansokuError>

/** Every failure talking to kansoku: a problem document, a Relay page error, or neither. */
export class KansokuError extends Error {
  readonly status: number
  readonly code: string
  readonly title: string
  readonly detail: string
  readonly retryable: boolean
  readonly parameter?: string
  /**
   * Set by a client call on a resource's collection route (for example `"analyses"` on
   * `GET /analyses`), so a 404 there can be told apart from a 404 for one missing item.
   */
  readonly resource?: string

  constructor(fields: {
    status: number
    code: string
    title: string
    detail: string
    retryable: boolean
    parameter?: string | null
    resource?: string | null
  }) {
    super(`${fields.code}: ${fields.detail}`)
    this.name = "KansokuError"
    this.status = fields.status
    this.code = fields.code
    this.title = fields.title
    this.detail = fields.detail
    this.retryable = fields.retryable
    if (fields.parameter != null) this.parameter = fields.parameter
    if (fields.resource != null) this.resource = fields.resource
  }

  /** The same failure, marked as answered by `resource`'s collection route. */
  onCollection(resource: string): KansokuError {
    return new KansokuError({ ...this.toJSON(), resource })
  }

  static fromProblem(problem: ProblemDetails): KansokuError {
    return new KansokuError(problem)
  }

  static fromRelayError(status: number, body: RelayPageError): KansokuError {
    return new KansokuError({
      status,
      code: body.code,
      title: "Bad Request",
      detail: body.message,
      retryable: body.retryable,
      parameter: body.parameter,
    })
  }

  /** A response that is neither the documented success nor a documented failure. */
  static unparseable(status: number, text: string): KansokuError {
    return new KansokuError({
      status,
      code: "unparseable_response",
      title: "Unparseable response",
      detail: `kansoku answered HTTP ${status} with an unexpected body: ${text.slice(0, 200)}`,
      retryable: status >= 500,
    })
  }

  static network(cause: unknown): KansokuError {
    return new KansokuError({
      status: 0,
      code: "network_error",
      title: "Network error",
      detail: cause instanceof Error ? cause.message : String(cause),
      retryable: true,
    })
  }

  toJSON(): SerializedKansokuError {
    return {
      kind: "kansoku",
      status: this.status,
      code: this.code,
      title: this.title,
      detail: this.detail,
      retryable: this.retryable,
      ...(this.parameter === undefined ? {} : { parameter: this.parameter }),
      ...(this.resource === undefined ? {} : { resource: this.resource }),
    }
  }

  static fromJSON(json: SerializedKansokuError): KansokuError {
    return new KansokuError(json)
  }
}

/**
 * True when the connection's kansoku has no saved-analysis resource (kansoku's IR-19 is not
 * deployed there): its collection route answered 404 or 405. A supported collection never answers
 * 404, so this is distinct from one analysis having been deleted.
 */
export function isAnalysesUnavailable(error: unknown): boolean {
  return (
    error instanceof KansokuError &&
    error.resource === "analyses" &&
    (error.status === 404 || error.status === 405)
  )
}

/** The retention parameters kansoku's IR-20 adds; a kansoku without it rejects each by name. */
const RETENTION_FEATURE_PARAMETERS = [
  "period",
  "startEvent",
  "returnEvent",
  "startFilter",
  "returnFilter",
] as const

/**
 * True when kansoku refused one of IR-20's retention parameters as unsupported: it predates
 * weekly and monthly cohorts and separate start and return events. kansoku says
 * "unsupported query parameter: <name>", the fake "<route> does not accept <name>".
 */
export function isRetentionFeatureUnsupported(error: unknown): boolean {
  if (!(error instanceof KansokuError)) return false
  if (error.status !== 400 || error.code !== "unsupported_query_parameter") return false
  const named = error.parameter ?? error.detail.match(/(?:: |accept )([A-Za-z]+)\s*$/)?.[1]
  return RETENTION_FEATURE_PARAMETERS.some((name) => name === named)
}
