import { parseDate } from "@internationalized/date"
import type { MetricQuery, MetricResult } from "@kansoku-ui/api"
import { KansokuError, reductionOf } from "@kansoku-ui/api"
import { COHORT_PART_KEY } from "@kansoku-ui/charts"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { runMetric } from "@/server/kansoku"

import {
  activeComposition,
  type Compose,
  composeSchema,
  PENDING_LABELS,
  partQueriesOf,
  type PartQuery,
  registerComposition,
  unregisterComposition,
  useCompositionLabels,
} from "./composition"
import { metricTabSearchSchema, queryOfState } from "./search"
import { useMetricResults } from "./use-metric-results"

vi.mock("@/server/kansoku", () => ({ runMetric: vi.fn() }))
vi.mock("@/lib/connection", () => ({
  useConnection: () => ({ active: { id: "default", name: "Default", host: "h" } }),
}))

const ID = "00000000-0000-4000-8000-000000000001"
const query: MetricQuery = {
  route: "events",
  from: parseDate("2026-07-01"),
  to: parseDate("2026-07-31"),
  timeGrain: "day",
  filters: [],
}
const cohorts: Compose = { by: "cohorts", ids: [ID] }
const answer = (metric: string, value: number): MetricResult => ({
  metric,
  points: [{ bucket: "2026-07-01", group: {}, value }],
})
const part = (id: string, fields: Partial<PartQuery> = {}): PartQuery => ({
  id,
  label: id,
  query,
  valueKind: "count",
  reduction: "sum",
  ...fields,
})

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

afterEach(() => {
  unregisterComposition("cohorts")
  unregisterComposition("metrics")
})

describe("the compose slot", () => {
  it("accepts one to six cohorts by UUID, and refuses anything else", () => {
    expect(composeSchema.safeParse(cohorts).success).toBe(true)
    expect(composeSchema.safeParse({ by: "cohorts", ids: [] }).success).toBe(false)
    expect(composeSchema.safeParse({ by: "cohorts", ids: ["nope"] }).success).toBe(false)
    expect(composeSchema.safeParse({ by: "cohorts", ids: Array(7).fill(ID) }).success).toBe(false)
  })

  it("accepts one or two metric variants", () => {
    const variant = { route: "sessions", measure: "bounce_rate" }
    expect(composeSchema.safeParse({ by: "metrics", metrics: [variant] }).success).toBe(true)
    expect(
      composeSchema.safeParse({ by: "metrics", metrics: [variant, variant, variant] }).success,
    ).toBe(false)
  })

  it("survives the tab schema, and stays out of the query", () => {
    const state = metricTabSearchSchema.parse({
      route: "events",
      from: "2026-07-01",
      to: "2026-07-31",
      filters: [],
      compose: cohorts,
    })
    expect(state.compose).toEqual(cohorts)
    expect(queryOfState(state)).not.toHaveProperty("compose")
  })
})

describe("partQueriesOf", () => {
  it("is the query alone without a composition", () => {
    const [only, ...rest] = partQueriesOf({}, query, {})
    expect(rest).toEqual([])
    expect(only).toEqual({
      id: "base",
      label: "",
      query,
      valueKind: "count",
      reduction: reductionOf(query),
    })
  })

  it("ignores a value nobody registered, without losing it", () => {
    const state = { compose: cohorts }
    expect(activeComposition(state)).toBeNull()
    expect(partQueriesOf(state, query, {}).map((one) => one.id)).toEqual(["base"])
    expect(state.compose).toEqual(cohorts)
  })

  it("asks the registered resolver, tags its parts, and caps them", () => {
    registerComposition("cohorts", {
      label: "Cohorts",
      Control: () => null,
      resolve: ({ labels }) =>
        Array.from({ length: 10 }, (_, index) => part(`p${index}`, { label: labels[ID] ?? "?" })),
    })
    const state = { compose: cohorts }
    expect(activeComposition(state)).toBe("cohorts")
    const parts = partQueriesOf(state, query, { [ID]: "Power users" })
    expect(parts).toHaveLength(8)
    expect(parts[0]?.label).toBe("Power users")
    expect(parts[0]?.partKey).toBe(COHORT_PART_KEY)
  })

  it("calls every registered label hook, in order", () => {
    registerComposition("cohorts", {
      label: "Cohorts",
      Control: () => null,
      resolve: () => [],
      useLabels: () => ({ a: "from cohorts", b: "from cohorts" }),
    })
    registerComposition("metrics", {
      label: "Metrics",
      Control: () => null,
      resolve: () => [],
      useLabels: () => ({ b: "from metrics" }),
    })
    const { result } = renderHook(() => useCompositionLabels(cohorts))
    expect(result.current).toEqual({ a: "from cohorts", b: "from metrics" })
  })
})

describe("names that are still loading", () => {
  it("answers pending, so a chart waits instead of naming a known cohort unknown", () => {
    registerComposition("cohorts", {
      label: "Cohorts",
      Control: () => null,
      resolve: () => [],
      useLabels: () => null,
    })
    registerComposition("metrics", {
      label: "Metrics",
      Control: () => null,
      resolve: () => [],
      useLabels: () => ({ a: "known" }),
    })
    const { result } = renderHook(() => useCompositionLabels(cohorts))
    expect(result.current).toBe(PENDING_LABELS)
  })
})

describe("useMetricResults", () => {
  beforeEach(() => {
    vi.mocked(runMetric).mockReset()
  })

  it("returns one plain part exactly as kansoku answered", async () => {
    const plain = answer("events", 1)
    vi.mocked(runMetric).mockResolvedValue({ ok: true, data: plain } as never)
    const parts = [part("base", { label: "" })]
    const { result } = renderHook(() => useMetricResults(parts), { wrapper })
    await waitFor(() => expect(result.current.composed).toBeDefined())
    expect(result.current.composed).toEqual(plain)
    expect(result.current.problems).toEqual([])
  })

  it("composes tagged parts once every part has answered", async () => {
    const slow = Promise.withResolvers<unknown>()
    vi.mocked(runMetric)
      .mockResolvedValueOnce({ ok: true, data: answer("events", 1) } as never)
      .mockImplementationOnce(() => slow.promise as never)
    const other = { ...query, to: parseDate("2026-07-30") }
    const parts = [
      part("a", { label: "A", partKey: COHORT_PART_KEY }),
      part("b", { label: "B", partKey: COHORT_PART_KEY, query: other }),
    ]
    const { result } = renderHook(() => useMetricResults(parts), { wrapper })
    await waitFor(() => expect(result.current.parts[0]?.result).toBeDefined())
    expect(result.current.composed).toBeUndefined()
    slow.resolve({ ok: true, data: answer("events", 2) })
    await waitFor(() => expect(result.current.composed).toBeDefined())
    expect(result.current.composed?.points.map((point) => point.group[COHORT_PART_KEY])).toEqual([
      "A",
      "B",
    ])
  })

  it("leaves untagged parts for the caller to read one by one", async () => {
    vi.mocked(runMetric).mockResolvedValue({ ok: true, data: answer("events", 1) } as never)
    const other = { ...query, to: parseDate("2026-07-30") }
    const parts = [part("a"), part("b", { query: other })]
    const { result } = renderHook(() => useMetricResults(parts), { wrapper })
    await waitFor(() => expect(result.current.parts[1]?.result).toBeDefined())
    expect(result.current.composed).toBeUndefined()
  })

  it("names a part that failed, and composes nothing", async () => {
    const failure = new KansokuError({
      status: 404,
      code: "cohort_not_found",
      title: "Not found",
      detail: "gone",
    } as never)
    vi.mocked(runMetric)
      .mockResolvedValueOnce({ ok: true, data: answer("events", 1) } as never)
      .mockRejectedValueOnce(failure)
    const other = { ...query, to: parseDate("2026-07-30") }
    const parts = [
      part("a", { label: "A", partKey: COHORT_PART_KEY }),
      part("b", { label: "B", partKey: COHORT_PART_KEY, query: other }),
    ]
    const { result } = renderHook(() => useMetricResults(parts), { wrapper })
    await waitFor(() => expect(result.current.parts[1]?.error).toBeTruthy())
    expect(result.current.parts[1]?.part.label).toBe("B")
    expect(result.current.composed).toBeUndefined()
  })

  it("keeps the last answers on screen while the next ones load", async () => {
    const slow = Promise.withResolvers<unknown>()
    vi.mocked(runMetric)
      .mockResolvedValueOnce({ ok: true, data: answer("events", 1) } as never)
      .mockImplementationOnce(() => slow.promise as never)
    const first = [part("base", { label: "" })]
    const later = { ...query, to: parseDate("2026-07-30") }
    const second = [part("base", { label: "", query: later })]
    const { result, rerender } = renderHook(({ parts }) => useMetricResults(parts), {
      wrapper,
      initialProps: { parts: first },
    })
    await waitFor(() => expect(result.current.composed?.points[0]?.value).toBe(1))
    rerender({ parts: second })
    // Past the debounce, the second query is in flight and has no data of its own.
    await waitFor(() => expect(runMetric).toHaveBeenCalledTimes(2), { timeout: 2000 })
    expect(result.current.isFetching).toBe(true)
    expect(result.current.composed?.points[0]?.value).toBe(1)
    expect(result.current.parts[0]?.result?.points[0]?.value).toBe(1)
    slow.resolve({ ok: true, data: answer("events", 2) })
    await waitFor(() => expect(result.current.composed?.points[0]?.value).toBe(2))
    expect(result.current.parts[0]?.result?.points[0]?.value).toBe(2)
  })

  it("applies a new name at once, without asking again", async () => {
    vi.mocked(runMetric).mockResolvedValue({ ok: true, data: answer("events", 1) } as never)
    const named = (label: string) => [part("a", { label, partKey: COHORT_PART_KEY })]
    const { result, rerender } = renderHook(({ parts }) => useMetricResults(parts), {
      wrapper,
      initialProps: { parts: named("Unknown cohort") },
    })
    await waitFor(() => expect(result.current.composed).toBeDefined())
    rerender({ parts: named("Power users") })
    // Well inside the debounce.
    expect(result.current.composed?.points[0]?.group[COHORT_PART_KEY]).toBe("Power users")
    expect(runMetric).toHaveBeenCalledTimes(1)
  })

  it("sends nothing while any part is invalid", async () => {
    const backwards = { ...query, from: parseDate("2026-08-01"), to: parseDate("2026-07-01") }
    const parts = [part("a"), part("b", { query: backwards })]
    const { result } = renderHook(() => useMetricResults(parts), { wrapper })
    expect(result.current.problems.length).toBeGreaterThan(0)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(runMetric).not.toHaveBeenCalled()
  })
})
