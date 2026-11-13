import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import { createKansokuClient } from "./client"
import { isAnalysesUnavailable, KansokuError } from "./errors"
import metricResult from "./wire/__fixtures__/metric-result.json"
import problem from "./wire/__fixtures__/problem.json"
import relayPage from "./wire/__fixtures__/relay-page.json"
import userCounts from "./wire/__fixtures__/user-counts.json"
import userEvents from "./wire/__fixtures__/user-events-page.json"
import userProfile from "./wire/__fixtures__/user-profile.json"
import usersPage from "./wire/__fixtures__/users-page.json"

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
    const payload = status === 204 ? null : body
    return new Response(payload, { status, headers: { "content-type": contentType } })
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

  it("lists users with search, order, trait terms and a cohort, each its own filter", async () => {
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(usersPage))
    const page = await client.users.list({
      from: "2026-11-01",
      to: "2026-11-12",
      search: "acme",
      order: "first_seen",
      traits: [
        { dimension: "user:plan", op: "eq", value: "pro" },
        { dimension: "user:company_size", op: "gt", value: 10 },
      ],
      cohort: { id: "c-1", op: "neq" },
      first: 50,
    })
    expect(page.edges[0]?.node.userId).toBe("user-003/eu")
    const url = new URL(requests[0]?.url ?? "")
    expect(url.pathname).toBe("/users")
    expect(url.searchParams.get("order")).toBe("firstActivity")
    expect(url.searchParams.get("search")).toBe("acme")
    expect(url.searchParams.getAll("filter").map((text) => JSON.parse(text))).toEqual([
      { dimension: "user:plan", op: "eq", value: "pro" },
      { dimension: "user:company_size", op: "gt", value: 10 },
      { dimension: "cohort", op: "neq", value: "c-1" },
    ])
    expect(url.searchParams.get("first")).toBe("50")
  })

  it("sends a bare directory request with no parameters", async () => {
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(usersPage))
    await client.users.list()
    expect(requests[0]?.url).toBe("http://k.test/users")
  })

  it("encodes a user ID holding a slash as one path segment", async () => {
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(userProfile))
    const profile = await client.users.get("user-003/eu")
    expect(profile.userId).toBe("user-001")
    expect(requests[0]?.url).toBe("http://k.test/users/user-003%2Feu")
  })

  it("selects history by one name with eq and several with in", async () => {
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(userEvents))
    await client.users.events("a@b:c", { eventNames: ["page_view"], first: 4 })
    await client.users.events("a@b:c", {
      from: "2026-11-01",
      to: "2026-11-08",
      eventNames: ["page_view", "feature_used"],
      after: "cur",
    })
    const [one, several] = requests.map((request) => new URL(request.url))
    expect(one?.pathname).toBe("/users/a%40b%3Ac/events")
    expect(JSON.parse(one?.searchParams.get("filter") ?? "")).toEqual({
      dimension: "event_name",
      op: "eq",
      value: "page_view",
    })
    expect(JSON.parse(several?.searchParams.get("filter") ?? "")).toEqual({
      dimension: "event_name",
      op: "in",
      value: ["page_view", "feature_used"],
    })
    expect(several?.searchParams.get("from")).toBe("2026-11-01")
    expect(several?.searchParams.get("after")).toBe("cur")
  })

  it("ANDs a host term after the event-name term, eq for one host and in for several", async () => {
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(userEvents))
    await client.users.events("u", { hosts: ["app.example.com"], first: 50 })
    await client.users.events("u", {
      eventNames: ["page_view", "signup"],
      hosts: ["app.example.com", "docs.example.com"],
    })
    const [one, both] = requests.map((request) => new URL(request.url))
    expect(one?.searchParams.getAll("filter").map((text) => JSON.parse(text))).toEqual([
      { dimension: "host", op: "eq", value: "app.example.com" },
    ])
    expect(one?.searchParams.get("first")).toBe("50")
    expect(both?.searchParams.getAll("filter").map((text) => JSON.parse(text))).toEqual([
      { dimension: "event_name", op: "in", value: ["page_view", "signup"] },
      { dimension: "host", op: "in", value: ["app.example.com", "docs.example.com"] },
    ])
  })

  it("reads a user's site list with the history's range and event names", async () => {
    // The response is kansoku plan 71's stated contract example.
    const body = {
      hosts: [
        { host: "app.example", eventCount: 3, lastOccurredAt: "2026-07-02T10:00:00.000Z" },
        { host: "docs.example", eventCount: 1, lastOccurredAt: "2026-07-01T09:00:00.000Z" },
        { host: null, eventCount: 1, lastOccurredAt: "2026-07-01T08:00:00.000Z" },
      ],
    }
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(body))
    const hosts = await client.users.hosts("user-003/eu")
    expect(hosts).toEqual([
      { host: "app.example", eventCount: 3, lastSeenAt: "2026-07-02T10:00:00.000Z" },
      { host: "docs.example", eventCount: 1, lastSeenAt: "2026-07-01T09:00:00.000Z" },
      { host: null, eventCount: 1, lastSeenAt: "2026-07-01T08:00:00.000Z" },
    ])
    expect(requests[0]?.url).toBe("http://k.test/users/user-003%2Feu/hosts")
    await client.users.hosts("u", {
      from: "2026-11-01",
      to: "2026-11-08",
      eventNames: ["page_view"],
    })
    const url = new URL(requests[1]?.url ?? "")
    expect(url.pathname).toBe("/users/u/hosts")
    expect(url.searchParams.get("from")).toBe("2026-11-01")
    expect(url.searchParams.get("to")).toBe("2026-11-08")
    expect(url.searchParams.getAll("filter").map((text) => JSON.parse(text))).toEqual([
      { dimension: "event_name", op: "eq", value: "page_view" },
    ])
  })

  it("reads activity counts for a range", async () => {
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(userCounts))
    expect(await client.users.counts(july)).toEqual({ identified: 3, anonymous: 3 })
    expect(requests[0]?.url).toBe(
      "http://k.test/users/activity-counts?from=2026-07-01&to=2026-08-01",
    )
  })

  it("answers user_not_found as a KansokuError", async () => {
    const body = {
      code: "user_not_found",
      detail: "user does not exist in this account",
      retryable: false,
      status: 404,
      title: "Not Found",
      type: "about:blank",
    }
    const { client } = stubbed(404, "application/problem+json", JSON.stringify(body))
    const error = await failure(() => client.users.get("nobody"))
    expect(error.status).toBe(404)
    expect(error.code).toBe("user_not_found")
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

describe("saved analyses", () => {
  const saved = {
    id: "a1",
    name: "Visit to signup",
    description: null,
    kind: "funnel",
    documentVersion: 1,
    document: { tab: "funnel" },
    revision: "3",
    createdAt: "2026-11-12T00:00:00Z",
    updatedAt: "2026-11-12T00:00:00Z",
  }
  const input = {
    name: "Visit to signup",
    kind: "funnel" as const,
    documentVersion: 1,
    document: { tab: "funnel" },
  }
  const notFound = JSON.stringify({
    type: "about:blank",
    title: "Not Found",
    status: 404,
    detail: "no route /analyses",
    code: "not_found",
    retryable: false,
  })

  it("lists with the page and the kind filter", async () => {
    const page = {
      edges: [{ node: { ...saved, revision: 3 }, cursor: "c1" }],
      pageInfo: relayPage.pageInfo,
    }
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(page))
    const result = await client.analyses.list({ first: 100, after: "c0" }, { kind: "funnel" })
    expect(result.edges[0]?.node.revision).toBe("3")
    expect(requests[0]?.url).toBe("http://k.test/analyses?first=100&after=c0&kind=funnel")
  })

  it("creates, replaces with the revision in the body, and deletes with it as a parameter", async () => {
    const { client, requests } = stubbed(200, "application/json", JSON.stringify(saved))
    await client.analyses.create(input)
    await client.analyses.replace("a/1", input, "3")
    await client.analyses.get("a1")
    expect(requests.map((request) => `${request.method} ${request.url}`)).toEqual([
      "POST http://k.test/analyses",
      "PUT http://k.test/analyses/a%2F1",
      "GET http://k.test/analyses/a1",
    ])
    expect(JSON.parse(requests[0]?.body ?? "")).toEqual(input)
    // kansoku's revision is a JSON integer; the UI keeps it as text.
    expect(JSON.parse(requests[1]?.body ?? "")).toEqual({ ...input, revision: 3 })

    const deleting = stubbed(200, "application/json", "true")
    await expect(deleting.client.analyses.delete("a1", "3")).resolves.toBeUndefined()
    expect(deleting.requests[0]?.method).toBe("DELETE")
    expect(deleting.requests[0]?.url).toBe("http://k.test/analyses/a1?revision=3")
  })

  it("tells a kansoku without the resource from a deleted analysis", async () => {
    const { client } = stubbed(404, "application/problem+json", notFound)
    const listed = await failure(() => client.analyses.list())
    expect(listed.resource).toBe("analyses")
    expect(isAnalysesUnavailable(listed)).toBe(true)
    expect(isAnalysesUnavailable(await failure(() => client.analyses.create(input)))).toBe(true)
    expect(isAnalysesUnavailable(await failure(() => client.analyses.get("a1")))).toBe(false)

    const unsupported = stubbed(405, "text/plain", "Method Not Allowed")
    expect(isAnalysesUnavailable(await failure(() => unsupported.client.analyses.list()))).toBe(
      true,
    )
    const conflict = stubbed(409, "application/problem+json", notFound.replace("404", "409"))
    expect(isAnalysesUnavailable(await failure(() => conflict.client.analyses.list()))).toBe(false)
  })

  it("keeps the collection marker across the server-function boundary", async () => {
    const { client } = stubbed(404, "application/problem+json", notFound)
    const error = await failure(() => client.analyses.list())
    const copy = KansokuError.fromJSON(JSON.parse(JSON.stringify(error)))
    expect(isAnalysesUnavailable(copy)).toBe(true)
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
