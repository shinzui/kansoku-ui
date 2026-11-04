import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import { createKansokuClient } from "./client"
import { KansokuError } from "./errors"
import metricResult from "./wire/__fixtures__/metric-result.json"
import problem from "./wire/__fixtures__/problem.json"
import relayPage from "./wire/__fixtures__/relay-page.json"

interface Recorded {
  url: string
  method: string
  headers: Record<string, string>
  body?: string
}

function stubbed(status: number, contentType: string, body: string) {
  const requests: Recorded[] = []
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requests.push({
      url: String(input),
      method: init?.method ?? "GET",
      headers: init?.headers as Record<string, string>,
      ...(typeof init?.body === "string" ? { body: init.body } : {}),
    })
    return new Response(body, { status, headers: { "content-type": contentType } })
  }) as typeof globalThis.fetch
  const client = createKansokuClient({ baseUrl: "http://k.test/", token: "ksk_s_t", fetch })
  return { client, requests }
}

const july = { from: parseDate("2026-07-01"), to: parseDate("2026-08-01"), filters: [] }

async function failure(run: () => Promise<unknown>): Promise<KansokuError> {
  try {
    await run()
  } catch (error) {
    if (error instanceof KansokuError) return error
    throw error
  }
  throw new Error("expected a KansokuError")
}

describe("createKansokuClient", () => {
  it("parses a metric answer with a parameterized JSON media type", async () => {
    const { client, requests } = stubbed(
      200,
      "application/json;charset=utf-8",
      JSON.stringify(metricResult),
    )
    const result = await client.metrics.events(july)
    expect(result.points[0]?.value).toBe(42)
    expect(requests[0]?.url).toBe("http://k.test/metrics/events?from=2026-07-01&to=2026-08-01")
    expect(requests[0]?.headers.Authorization).toBe("Bearer ksk_s_t")
    expect(requests[0]?.headers.Accept).toBe("application/json, application/problem+json")
  })

  it("dispatches run on the route and camel-cases nested routes", async () => {
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(metricResult))
    await client.metrics.run({ ...july, route: "page-views" })
    await client.metrics.pageViews(july)
    await client.metrics.experimentsConversion({ ...july, experiment: "x", event: "y" })
    expect(requests.map((request) => new URL(request.url).pathname)).toEqual([
      "/metrics/page-views",
      "/metrics/page-views",
      "/metrics/experiments/conversion",
    ])
  })

  it("turns a problem document into a KansokuError", async () => {
    const { client } = stubbed(400, "application/problem+json", JSON.stringify(problem))
    const error = await failure(() => client.metrics.events(july))
    expect(error.code).toBe("metric_result_too_large")
    expect(error.status).toBe(400)
    expect(error.retryable).toBe(false)
    expect(error.detail).toContain("10000")
  })

  it("turns a Relay page fault into a KansokuError with its parameter", async () => {
    const body = { code: "invalid_cursor", message: "stale", retryable: false, parameter: "after" }
    const { client } = stubbed(400, "application/json;charset=utf-8", JSON.stringify(body))
    const error = await failure(() => client.cohorts.list({ after: "x" }))
    expect(error.code).toBe("invalid_cursor")
    expect(error.parameter).toBe("after")
  })

  it("keeps the status of a 401 and a 403 problem", async () => {
    for (const status of [401, 403]) {
      const body = { ...problem, status, code: "unauthorized", title: "Unauthorized" }
      const { client } = stubbed(status, "application/problem+json", JSON.stringify(body))
      expect((await failure(() => client.metrics.events(july))).status).toBe(status)
    }
  })

  it("reports an HTML 502 and a malformed success as unparseable", async () => {
    const html = stubbed(502, "text/html", "<html>bad gateway</html>")
    const htmlError = await failure(() => html.client.metrics.events(july))
    expect(htmlError.code).toBe("unparseable_response")
    expect(htmlError.status).toBe(502)
    expect(htmlError.retryable).toBe(true)
    const wrong = stubbed(200, "application/json", '{"metric":"events"}')
    expect((await failure(() => wrong.client.metrics.events(july))).code).toBe(
      "unparseable_response",
    )
  })

  it("reports a failed fetch as a retryable network error", async () => {
    const client = createKansokuClient({
      baseUrl: "http://k.test",
      token: "t",
      fetch: (() => Promise.reject(new Error("connection refused"))) as typeof globalThis.fetch,
    })
    const error = await failure(() => client.health.live())
    expect(error.code).toBe("network_error")
    expect(error.retryable).toBe(true)
  })

  it("lists cohorts with Relay arguments", async () => {
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(relayPage))
    const page = await client.cohorts.list({ first: 20 })
    expect(page.edges).toHaveLength(1)
    expect(requests[0]?.url).toBe("http://k.test/cohorts?first=20")
    expect(requests[0]?.method).toBe("GET")
  })

  it("sends a JSON body on mutations", async () => {
    const created = relayPage.edges[0]?.node
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(created))
    await client.cohorts.create({ name: "q3_beta", kind: "static" })
    expect(requests[0]?.method).toBe("POST")
    expect(requests[0]?.headers["Content-Type"]).toBe("application/json")
    expect(JSON.parse(requests[0]?.body ?? "")).toEqual({ name: "q3_beta", kind: "static" })
  })

  it("reads member pages with the date range and page arguments", async () => {
    const page = { edges: [{ node: "alice", cursor: "c" }], pageInfo: relayPage.pageInfo }
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(page))
    const members = await client.cohorts.members("id", {
      from: july.from,
      to: july.to,
      first: 5,
    })
    expect(members.edges[0]?.node).toBe("alice")
    expect(requests[0]?.url).toBe(
      "http://k.test/cohorts/id/members?from=2026-07-01&to=2026-08-01&first=5",
    )
  })

  it("answers a failed readiness probe instead of throwing", async () => {
    const body = {
      status: "failed",
      check: "writer_alive",
      failingSince: "2026-11-04T00:00:00Z",
    }
    const { client } = stubbed(503, "application/json", JSON.stringify(body))
    const probe = await client.health.ready()
    expect(probe.httpStatus).toBe(503)
    expect(probe.health.check).toBe("writer_alive")
  })

  it("does not surface the delete response body", async () => {
    const { client, requests } = stubbed(200, "application/json", "true")
    await expect(client.definitions.delete("id")).resolves.toBeUndefined()
    expect(requests[0]?.method).toBe("DELETE")
  })
})

describe("KansokuError serialization", () => {
  it("round-trips the serialized form", () => {
    const error = new KansokuError({
      status: 400,
      code: "invalid_cursor",
      title: "Bad Request",
      detail: "stale",
      retryable: false,
      parameter: "after",
    })
    const copy = KansokuError.fromJSON(JSON.parse(JSON.stringify(error)))
    expect(copy).toBeInstanceOf(KansokuError)
    expect(copy.toJSON()).toEqual(error.toJSON())
    expect(error.toJSON().kind).toBe("kansoku")
  })
})
