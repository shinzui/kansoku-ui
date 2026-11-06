import type {
  FilterGroup,
  MetricPoint,
  MetricQuery,
  MetricResult,
  TimeGrain,
} from "@kansoku-ui/api"
import { headlineOf, type ValueKind, weightedReduce } from "@kansoku-ui/charts"
import type { LucideIcon } from "lucide-react"

import type { Population } from "./scope"
import type { Period } from "./search"

/**
 * One number on a report with its trend. `queries` are at most eight (ADR-8) for one period and the
 * filters its population already honours; `combine` turns their answers, in the same order, into
 * the series a sparkline draws and the exact headline over the period.
 */
export interface ReportFigure {
  id: string
  title: string
  valueKind: ValueKind
  population: Population
  queries: (period: Period, filters: FilterGroup[], grain: TimeGrain) => MetricQuery[]
  combine: (results: MetricResult[]) => {
    series: MetricResult
    headline: number | null
    /** A line under the number, for example "of visitors · 42 people on an average day". */
    caption?: string
  }
  /** The query "Open in explorer" opens, drawn as a line. */
  explore: (period: Period, filters: FilterGroup[], grain: TimeGrain) => MetricQuery
  /** Shown beside the title, for example "daily average". */
  note?: string
  /** Drawn before the title, for example a key event's role. */
  icon?: LucideIcon
  /** Names the icon for screen readers, for example "Conversion goal". */
  iconLabel?: string
}

const EMPTY: MetricResult = { metric: "", points: [] }
const nth = (results: readonly MetricResult[], index: number) => results[index] ?? EMPTY

const sumOf = (result: MetricResult) => headlineOf(result, { statAggregate: "sum" })

/**
 * Unique page viewers per day, the visitors tile's sparkline and the main chart's line. Always
 * daily, so the line has the same shape at any period length.
 */
export const visitorsQuery = (period: Period, filters: FilterGroup[]): MetricQuery => ({
  route: "custom",
  events: ["page_view"],
  aggregation: "unique_count",
  ...period,
  timeGrain: "day",
  filters,
})

/**
 * Unique page viewers over the whole period, each counted once however many days they came back
 * (kansoku's `timeGrain=none`, IR-4): adding the daily counts would count them once per day.
 */
export const wholeRangeVisitorsQuery = (period: Period, filters: FilterGroup[]): MetricQuery => ({
  ...visitorsQuery(period, filters),
  timeGrain: "none",
})

/** The one value of an ungrouped whole-range answer, or null when it has none. */
export const wholeRangeValue = (result: MetricResult): number | null =>
  result.points.find((point) => point.bucket === null)?.value ?? null

export const pageViewsQuery = (
  period: Period,
  filters: FilterGroup[],
  grain: TimeGrain,
): MetricQuery => ({ route: "page-views", ...period, timeGrain: grain, filters })

export const sessionsQuery = (
  period: Period,
  filters: FilterGroup[],
  grain: TimeGrain,
  measure: "count" | "bounce_rate" | "average_duration_seconds" = "count",
): MetricQuery => ({ route: "sessions", measure, ...period, timeGrain: grain, filters })

/** A per-bucket rate weighted by sessions per bucket into the exact rate over the period. */
function sessionRate(
  id: string,
  title: string,
  valueKind: ValueKind,
  measure: "bounce_rate" | "average_duration_seconds",
): ReportFigure {
  return {
    id,
    title,
    valueKind,
    population: "session",
    queries: (period, filters, grain) => [
      sessionsQuery(period, filters, grain, measure),
      sessionsQuery(period, filters, grain),
    ],
    combine: (results) => ({
      series: nth(results, 0),
      headline: weightedReduce(nth(results, 0), nth(results, 1)),
    }),
    explore: (period, filters, grain) => sessionsQuery(period, filters, grain, measure),
  }
}

/** Page views over sessions per bucket; a bucket without sessions is absent, not zero. */
export function viewsPerSession(pageViews: MetricResult, sessions: MetricResult): MetricResult {
  const bySession = new Map(sessions.points.map((point) => [point.bucket, point.value]))
  const points: MetricPoint[] = []
  for (const point of pageViews.points) {
    const count = bySession.get(point.bucket)
    if (count === undefined || count === 0) continue
    points.push({ bucket: point.bucket, group: {}, value: point.value / count })
  }
  return { metric: "views_per_session", points }
}

/** A daily average of people is read as a whole number of people. */
export const wholeNumber = (value: number | null) => (value === null ? null : Math.round(value))

const oneDecimal = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10)

export const WEB_FIGURES: readonly ReportFigure[] = [
  {
    id: "visitors",
    title: "Visitors",
    valueKind: "count",
    population: "event",
    // The daily answer first: the main chart draws a figure's first query.
    queries: (period, filters) => [
      visitorsQuery(period, filters),
      wholeRangeVisitorsQuery(period, filters),
    ],
    combine: (results) => ({
      series: nth(results, 0),
      headline: wholeRangeValue(nth(results, 1)),
    }),
    explore: (period, filters) => visitorsQuery(period, filters),
  },
  {
    id: "page-views",
    title: "Page views",
    valueKind: "count",
    population: "event",
    queries: (period, filters, grain) => [pageViewsQuery(period, filters, grain)],
    combine: (results) => ({ series: nth(results, 0), headline: sumOf(nth(results, 0)) }),
    explore: pageViewsQuery,
  },
  {
    id: "sessions",
    title: "Sessions",
    valueKind: "count",
    population: "session",
    queries: (period, filters, grain) => [sessionsQuery(period, filters, grain)],
    combine: (results) => ({ series: nth(results, 0), headline: sumOf(nth(results, 0)) }),
    explore: (period, filters, grain) => sessionsQuery(period, filters, grain),
  },
  sessionRate("bounce-rate", "Bounce rate", "ratio", "bounce_rate"),
  sessionRate("session-length", "Session length", "seconds", "average_duration_seconds"),
  {
    id: "views-per-session",
    title: "Views per session",
    valueKind: "count",
    population: "both",
    queries: (period, filters, grain) => [
      pageViewsQuery(period, filters, grain),
      sessionsQuery(period, filters, grain),
    ],
    combine: (results) => {
      const sessions = sumOf(nth(results, 1))
      const views = sumOf(nth(results, 0))
      return {
        series: viewsPerSession(nth(results, 0), nth(results, 1)),
        headline: oneDecimal(sessions && views !== null ? views / sessions : null),
      }
    },
    explore: pageViewsQuery,
  },
]
