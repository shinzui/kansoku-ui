const TITLES: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  405: "Method Not Allowed",
  409: "Conflict",
  503: "Service Unavailable",
}

/** A failure with kansoku's RFC 9457 shape, thrown by the route modules and caught by the server. */
export class Problem extends Error {
  readonly status: number
  readonly code: string
  readonly detail: string
  readonly retryable: boolean

  constructor(status: number, code: string, detail: string, retryable = false) {
    super(`${code}: ${detail}`)
    this.status = status
    this.code = code
    this.detail = detail
    this.retryable = retryable
  }

  toResponse(): Response {
    const body = {
      type: "about:blank",
      title: TITLES[this.status] ?? "Error",
      status: this.status,
      detail: this.detail,
      code: this.code,
      retryable: this.retryable,
    }
    return new Response(JSON.stringify(body), {
      status: this.status,
      headers: { "content-type": "application/problem+json" },
    })
  }
}

export const badRequest = (code: string, detail: string) => new Problem(400, code, detail)

/** A Relay pagination fault: a plain JSON body, not a problem document, as kansoku answers it. */
export class RelayFault extends Error {
  readonly code: string
  readonly parameter: string

  constructor(code: string, message: string, parameter: string) {
    super(message)
    this.code = code
    this.parameter = parameter
  }

  toResponse(): Response {
    const body = {
      code: this.code,
      message: this.message,
      retryable: false,
      parameter: this.parameter,
    }
    return new Response(JSON.stringify(body), {
      status: 400,
      headers: { "content-type": "application/json;charset=utf-8" },
    })
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json;charset=utf-8" },
  })
}
