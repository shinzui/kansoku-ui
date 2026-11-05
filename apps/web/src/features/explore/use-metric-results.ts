import { type MetricResult, normalizeQuery, todayUtc, validateBounds } from "@kansoku-ui/api"
import { composeResults } from "@kansoku-ui/charts"
import { useQueries, type UseQueryResult } from "@tanstack/react-query"
import { useCallback, useMemo, useState } from "react"

import { useConnection } from "@/lib/connection"
import { metricQuery } from "@/lib/queries"

import { MAX_PARTS, type PartQuery } from "./composition"
import { DEBOUNCE_MS, useDebounced } from "./use-metric-result"

export interface PartAnswer {
  part: PartQuery
  result: MetricResult | undefined
  error: unknown
  isFetching: boolean
}

function composedOf(parts: readonly PartQuery[], answers: readonly UseQueryResult<MetricResult>[]) {
  const results = answers.map((answer) => answer.data)
  if (results.length === 0 || !results.every((result) => result !== undefined)) return undefined
  const key = parts[0]?.partKey
  // A plain answer stays exactly what kansoku said; parts with no key are the caller's to read.
  if (!key) return parts.length === 1 ? results[0] : undefined
  return composeResults(
    parts.map((part, index) => ({
      id: part.id,
      label: part.label,
      result: results[index] as MetricResult,
    })),
    key,
  )
}

interface Retained {
  composed: MetricResult | undefined
  byId: Readonly<Record<string, MetricResult>>
}

/**
 * Several answers for one chart: each part validated and run as its own cached query, because the
 * browser reaches kansoku only through server functions. Nothing is sent while any part is
 * invalid, and the last answers stay on screen while the next ones load.
 */
export function useMetricResults(parts: readonly PartQuery[]) {
  const { active } = useConnection()
  const bounded = useMemo(() => parts.slice(0, MAX_PARTS), [parts])
  const problems = useMemo(() => {
    const seen = new Map<string, { field: string; message: string }>()
    for (const part of bounded) {
      const result = validateBounds(part.query, todayUtc())
      if (result.ok) continue
      for (const problem of result.problems)
        seen.set(`${problem.field}:${problem.message}`, problem)
    }
    return [...seen.values()]
  }, [bounded])
  const key = JSON.stringify(bounded.map((part) => [part.id, normalizeQuery(part.query)]))
  const debounced = useDebounced(bounded, key, DEBOUNCE_MS)
  // A name is not a question: it applies at once, and only a changed query waits.
  const names = JSON.stringify(bounded.map((part) => [part.id, part.label]))
  const settled = useMemo(
    () =>
      debounced.map((part) => ({
        ...part,
        label: bounded.find((other) => other.id === part.id)?.label ?? part.label,
      })),
    // `bounded` is identified by `names` here.
    // oxlint-disable-next-line react/exhaustive-deps
    [debounced, names],
  )
  const enabled = problems.length === 0
  const combine = useCallback(
    (answers: UseQueryResult<MetricResult>[]) => ({
      answers,
      composed: composedOf(settled, answers),
    }),
    [settled],
  )
  const { answers, composed } = useQueries({
    queries: settled.map((part) => ({ ...metricQuery(active.id, part.query), enabled })),
    combine,
  })
  // `keepPreviousData` cannot do this: `useQueries` gives a changed key a new observer, with no
  // previous data to keep, and the result panel would unmount for every change to a query.
  const [retained, setRetained] = useState<Retained>({ composed: undefined, byId: {} })
  const partChanged = settled.some((part, index) => {
    const data = answers[index]?.data
    return data !== undefined && data !== retained.byId[part.id]
  })
  if (partChanged || (composed !== undefined && composed !== retained.composed)) {
    const byId: Record<string, MetricResult> = { ...retained.byId }
    for (const [index, part] of settled.entries()) {
      const data = answers[index]?.data
      if (data !== undefined) byId[part.id] = data
    }
    setRetained({ composed: composed ?? retained.composed, byId })
  }
  const results: PartAnswer[] = settled.map((part, index) => ({
    part,
    result: answers[index]?.data ?? retained.byId[part.id],
    error: answers[index]?.error ?? null,
    isFetching: answers[index]?.isFetching ?? false,
  }))
  const refetch = useCallback(() => {
    for (const answer of answers) void answer.refetch()
  }, [answers])
  return {
    problems,
    parts: results,
    /** One result per chart: the answer itself, or every part's tagged, once all have answered. */
    composed: composed ?? retained.composed,
    isFetching: answers.some((answer) => answer.isFetching),
    isPending: answers.some((answer) => answer.isPending),
    refetch,
  }
}
