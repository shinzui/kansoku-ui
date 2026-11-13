import { type MetricQuery, normalizeQuery, todayUtc, validateBounds } from "@kansoku-ui/api"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { useEffect, useMemo, useState } from "react"

import { useConnection } from "@/lib/connection"
import { metricQuery } from "@/lib/queries"

export const DEBOUNCE_MS = 400

/** The latest value after `delay` without change, identified by `key`. */
export function useDebounced<Value>(value: Value, key: string, delay: number): Value {
  const [settled, setSettled] = useState({ key, value })
  useEffect(() => {
    if (settled.key === key) return
    const timer = window.setTimeout(() => setSettled({ key, value }), delay)
    return () => window.clearTimeout(timer)
    // `value` is identified by `key`.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [key, delay, settled.key])
  return settled.value
}

/**
 * A query's answer: nothing is sent while the query is invalid, a problem explains itself before
 * kansoku would refuse it, and the last answer stays on screen while the next one loads, with
 * `answered` naming the query it answers.
 */
export function useMetricResult(query: MetricQuery) {
  const { active } = useConnection()
  const problems = useMemo(() => {
    const result = validateBounds(query, todayUtc())
    return result.ok ? [] : result.problems
  }, [query])
  const key = JSON.stringify(normalizeQuery(query))
  const debounced = useDebounced(query, key, DEBOUNCE_MS)
  const options = metricQuery(active.id, debounced)
  const answer = useQuery({
    ...options,
    enabled: problems.length === 0,
    placeholderData: keepPreviousData,
  })
  // The question `answer.data` answers: while the next answer loads, the last one stays on screen
  // and must keep its own labels (a daily answer is not "weekly" because the tab now asks weekly).
  const [answered, setAnswered] = useState(debounced)
  if (answer.data !== undefined && !answer.isPlaceholderData && answered !== debounced) {
    setAnswered(debounced)
  }
  return { problems, answer, answered }
}

/** The same range one period earlier: `[from − length, to − length)`. */
export function previousPeriod(query: MetricQuery): MetricQuery {
  const days = query.to.compare(query.from)
  return {
    ...query,
    from: query.from.subtract({ days }),
    to: query.to.subtract({ days }),
  }
}
