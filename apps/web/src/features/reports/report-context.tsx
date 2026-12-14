import type { CalendarDate } from "@internationalized/date"
import type { MetricQuery } from "@kansoku-ui/api"
import type { QueryClient } from "@tanstack/react-query"
import { createContext, type ReactNode, useContext } from "react"

import { metricQuery, teamMetricQuery } from "@/lib/queries"

import type { ReportFigure } from "./figures"
import { applyFilters, scopeQuery } from "./scope"
import {
  grainFor,
  type Period,
  type ReportFilter,
  type ReportPeriodPolicy,
  type ReportSearch,
  resolvePeriod,
  type ResolvedPeriod,
} from "./search"

/** Everything a report's figures are computed from: one value for the whole page. */
export interface ReportState extends ResolvedPeriod {
  today: CalendarDate
  policy: ReportPeriodPolicy
  search: ReportSearch
  grain: ReturnType<typeof grainFor>
  filters: ReportFilter[]
  /** The Meibo team every figure is narrowed to, if any. */
  team: string | undefined
}

export function resolveReport(
  search: ReportSearch,
  today: CalendarDate,
  policy: ReportPeriodPolicy = "closed-days",
): ReportState {
  const period = resolvePeriod(search, today, policy)
  return {
    ...period,
    today,
    policy,
    search,
    grain: grainFor(period.current),
    filters: search.filter ?? [],
    team: search.team,
  }
}

/** A report figure's query: kansoku's own, or narrowed to a Meibo team by the server. */
export function reportMetricQuery(connectionId: string, query: MetricQuery, team?: string) {
  return team === undefined
    ? metricQuery(connectionId, query)
    : teamMetricQuery(connectionId, query, team)
}

const ReportContext = createContext<ReportState | null>(null)

export function ReportProvider({ value, children }: { value: ReportState; children: ReactNode }) {
  return <ReportContext.Provider value={value}>{children}</ReportContext.Provider>
}

export function useReport(): ReportState {
  const report = useContext(ReportContext)
  if (!report) throw new Error("useReport is used outside the Reports layout")
  return report
}

/** A figure's queries for one period, or none when a report filter blocks it. */
export function figureQueries(figure: ReportFigure, period: Period, report: ReportState) {
  const { filters, blocked } = applyFilters(figure.population, report.filters)
  return blocked.length > 0 ? [] : figure.queries(period, filters, report.grain).map(scopeQuery)
}

/**
 * Prefetch, not ensure, on the server: the numbers arrive with the HTML, and one failing figure
 * renders its own problem rather than an error page. Comparable periods prefetch their deltas too.
 */
export async function prefetchFigures(
  queryClient: QueryClient,
  connectionId: string,
  figures: readonly ReportFigure[],
  report: ReportState,
): Promise<void> {
  const queries = figures.flatMap((figure) => [
    ...figureQueries(figure, report.current, report),
    ...(report.canCompare ? figureQueries(figure, report.previous, report) : []),
  ])
  await Promise.all(
    queries.map((query) =>
      queryClient.prefetchQuery({
        ...reportMetricQuery(connectionId, query, report.team),
        retry: false,
      }),
    ),
  )
}
