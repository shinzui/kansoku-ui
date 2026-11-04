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

  constructor(fields: {
    status: number
    code: string
    title: string
    detail: string
    retryable: boolean
    parameter?: string | null
  }) {
    super(`${fields.code}: ${fields.detail}`)
    this.name = "KansokuError"
    this.status = fields.status
    this.code = fields.code
    this.title = fields.title
    this.detail = fields.detail
    this.retryable = fields.retryable
    if (fields.parameter != null) this.parameter = fields.parameter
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
    }
  }

  static fromJSON(json: SerializedKansokuError): KansokuError {
    return new KansokuError(json)
  }
}
