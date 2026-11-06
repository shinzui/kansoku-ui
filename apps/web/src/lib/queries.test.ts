import { parseDate } from "@internationalized/date"
import { KansokuError, type MetricQuery } from "@kansoku-ui/api"
import { QueryClient } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { listDefinitions, runMetric } from "@/server/kansoku"

import { allDefinitionsQuery, connectionKey, metricQuery, shouldRetry } from "./queries"

vi.mock("@/server/kansoku", () => ({ runMetric: vi.fn(), listDefinitions: vi.fn() }))

const query: MetricQuery = {
  route: "events",
  from: parseDate("2026-07-01"),
  to: parseDate("2026-08-01"),
  filters: [],
}
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

describe("metricQuery", () => {
  beforeEach(() => vi.mocked(runMetric).mockReset())

  it("unwraps success and sends the search form with the connection id", async () => {
    const data = { metric: "events", points: [] }
    vi.mocked(runMetric).mockResolvedValue({ ok: true, data })
    await expect(client().fetchQuery(metricQuery("prod", query))).resolves.toEqual(data)
    expect(vi.mocked(runMetric).mock.calls[0]?.[0]).toEqual({
      data: {
        connectionId: "prod",
        query: { route: "events", from: "2026-07-01", to: "2026-08-01", filters: [] },
      },
    })
  })

  it("throws the problem as a KansokuError with its fields intact", async () => {
    vi.mocked(runMetric).mockResolvedValue({
      ok: false,
      error: {
        kind: "kansoku",
        status: 400,
        code: "metric_result_too_large",
        title: "Bad Request",
        detail: "narrow the query",
        retryable: false,
      },
    })
    const failure = await client()
      .fetchQuery(metricQuery("prod", query))
      .catch((error: unknown) => error)
    expect(failure).toBeInstanceOf(KansokuError)
    expect((failure as KansokuError).code).toBe("metric_result_too_large")
  })

  it("keys caches by connection and by the normalized question", () => {
    const [root, id] = metricQuery("prod", query).queryKey
    expect([root, id]).toEqual(connectionKey("prod"))
    const spelled = metricQuery("prod", { ...query, timeGrain: "day" }).queryKey
    expect(JSON.stringify(spelled)).toBe(JSON.stringify(metricQuery("prod", query).queryKey))
    expect(JSON.stringify(metricQuery("other", query).queryKey)).not.toBe(
      JSON.stringify(metricQuery("prod", query).queryKey),
    )
  })
})

const problem = (retryable: boolean) =>
  new KansokuError({ status: 400, code: "x", title: "t", detail: "d", retryable })

describe("shouldRetry", () => {
  it("never retries a permanent problem and bounds retryable ones", () => {
    expect(shouldRetry(0, problem(false))).toBe(false)
    expect(shouldRetry(0, problem(true))).toBe(true)
    expect(shouldRetry(2, problem(true))).toBe(false)
  })
})

const savedMetric = (id: string) => ({
  id,
  definition: {
    name: id,
    eventNames: ["page_view"],
    aggregation: "count" as const,
    filters: [],
    groupBy: [],
  },
  createdAt: "2026-11-06T00:00:00Z",
  updatedAt: "2026-11-06T00:00:00Z",
})

const definitionPage = (ids: string[], next: string | null) => ({
  ok: true as const,
  data: {
    edges: ids.map((id) => ({ node: savedMetric(id), cursor: id })),
    pageInfo: {
      hasNextPage: next !== null,
      hasPreviousPage: false,
      startCursor: ids[0] ?? null,
      endCursor: next,
    },
  },
})

describe("allDefinitionsQuery", () => {
  beforeEach(() => vi.mocked(listDefinitions).mockReset())

  it("follows the cursor through every page", async () => {
    vi.mocked(listDefinitions)
      .mockResolvedValueOnce(definitionPage(["a", "b"], "c1"))
      .mockResolvedValueOnce(definitionPage(["c"], "c2"))
      .mockResolvedValueOnce(definitionPage(["d"], null))
    const all = await client().fetchQuery(allDefinitionsQuery("prod"))
    expect(all.map((metric) => metric.id)).toEqual(["a", "b", "c", "d"])
    expect(vi.mocked(listDefinitions).mock.calls.map((call) => call[0])).toEqual([
      { data: { connectionId: "prod", page: { first: 100 } } },
      { data: { connectionId: "prod", page: { first: 100, after: "c1" } } },
      { data: { connectionId: "prod", page: { first: 100, after: "c2" } } },
    ])
  })

  it("stops after ten pages", async () => {
    vi.mocked(listDefinitions).mockImplementation(async () => definitionPage(["x"], "more"))
    const all = await client().fetchQuery(allDefinitionsQuery("prod"))
    expect(all).toHaveLength(10)
    expect(listDefinitions).toHaveBeenCalledTimes(10)
  })

  it("is invalidated with the other definitions", () => {
    expect(allDefinitionsQuery("prod").queryKey.slice(0, 3)).toEqual([
      ...connectionKey("prod"),
      "definitions",
    ])
  })
})
