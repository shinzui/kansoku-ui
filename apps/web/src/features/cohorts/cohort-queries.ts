import { type CalendarDate, parseDate } from "@internationalized/date"
import type { Dimension, FilterGroup, MetricQuery, MetricResult } from "@kansoku-ui/api"

/** A cohort as a filter: membership is judged as of the request's `to` (kansoku ADR-19). */
export function cohortFilter(id: string): FilterGroup {
  return { terms: [{ dimension: "cohort", op: "eq", value: id }] }
}

export function withCohort(query: MetricQuery, id: string): MetricQuery {
  return { ...query, filters: [...query.filters, cohortFilter(id)] }
}

/** How many of the cohort's members were active each day. */
export function activeMembersQuery(id: string, range: { from: string; to: string }): MetricQuery {
  return {
    route: "users",
    window: "calendar",
    timeGrain: "day",
    from: parseDate(range.from),
    to: parseDate(range.to),
    filters: [cohortFilter(id)],
  }
}

/** One closed day of a rolling window is an exact count of who was active in the last 30 days. */
function lastThirtyDays(to: string): { from: CalendarDate; to: CalendarDate } {
  const end = parseDate(to)
  return { from: end.subtract({ days: 1 }), to: end }
}

/** How the cohort's members divide by a dimension. */
export function compositionQuery(id: string, dimension: Dimension, to: string): MetricQuery {
  return {
    route: "users",
    window: "rolling30",
    timeGrain: "day",
    ...lastThirtyDays(to),
    groupBy: [dimension],
    filters: [cohortFilter(id)],
  }
}

/** One cohort as the filter and another as the grouping, whose values are `in` and `out`. */
export function overlapQuery(id: string, otherId: string, to: string): MetricQuery {
  return compositionQuery(id, `cohort:${otherId}` as Dimension, to)
}

/** The share of these members also in the other cohort; null when neither side has anyone. */
export function overlapShare(result: MetricResult, otherId: string): number | null {
  const key = `cohort:${otherId}`
  const valueOf = (side: string) =>
    result.points.find((point) => point.group[key] === side)?.value ?? 0
  const inside = valueOf("in")
  const total = inside + valueOf("out")
  return total === 0 ? null : inside / total
}
