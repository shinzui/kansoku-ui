import { type MetricResult, normalizeQuery, todayUtc, validateBounds } from "@kansoku-ui/api"
import { composeResults } from "@kansoku-ui/charts"
import { keepPreviousData, useQueries, type UseQueryResult } from "@tanstack/react-query"
import { useCallback, useMemo } from "react"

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
  const key = JSON.stringify(
    bounded.map((part) => [part.id, part.label, normalizeQuery(part.query)]),
  )
  const settled = useDebounced(bounded, key, DEBOUNCE_MS)
  const enabled = problems.length === 0
  const combine = useCallback(
    (answers: UseQueryResult<MetricResult>[]) => ({
      answers,
      composed: composedOf(settled, answers),
    }),
    [settled],
  )
  const { answers, composed } = useQueries({
    queries: settled.map((part) => ({
      ...metricQuery(active.id, part.query),
      enabled,
      placeholderData: keepPreviousData,
    })),
    combine,
  })
  const results: PartAnswer[] = settled.map((part, index) => ({
    part,
    result: answers[index]?.data,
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
    composed,
    isFetching: answers.some((answer) => answer.isFetching),
    isPending: answers.some((answer) => answer.isPending),
    refetch,
  }
}
