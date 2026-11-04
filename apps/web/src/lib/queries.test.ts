import { parseDate } from "@internationalized/date"
import { KansokuError, type MetricQuery } from "@kansoku-ui/api"
import { QueryClient } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { runMetric } from "@/server/kansoku"

import { connectionKey, metricQuery, shouldRetry } from "./queries"

vi.mock("@/server/kansoku", () => ({ runMetric: vi.fn() }))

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

describe("shouldRetry", () => {
  const problem = (retryable: boolean) =>
    new KansokuError({ status: 400, code: "x", title: "t", detail: "d", retryable })

  it("never retries a permanent problem and bounds retryable ones", () => {
    expect(shouldRetry(0, problem(false))).toBe(false)
    expect(shouldRetry(0, problem(true))).toBe(true)
    expect(shouldRetry(2, problem(true))).toBe(false)
  })
})
