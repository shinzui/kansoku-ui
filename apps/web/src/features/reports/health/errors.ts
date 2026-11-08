import type {
  Dimension,
  FilterGroup,
  MetricPoint,
  MetricQuery,
  MetricResult,
  QueryGrain,
  TimeGrain,
} from "@kansoku-ui/api"
import { formatValue, headlineOf, reduceResult } from "@kansoku-ui/charts"
import { BugIcon, FileWarningIcon } from "lucide-react"

import type { Breakdown, BreakdownColumn } from "../breakdowns"
import { type ReportFigure, wholeRangeValue } from "../figures"
import type { Period } from "../search"

/**
 * Bots run scripts and report errors no person saw. kansoku's site-health recipes filter every
 * error and people count with `is_bot:eq:false`, so the bot policy is one rule across the report.
 * `is_bot` is kansoku's one Boolean dimension: the operand must be `false`, not `"false"`.
 */
export const NOT_BOT: FilterGroup = { terms: [{ dimension: "is_bot", op: "eq", value: false }] }

/** The report's honoured filters, then the bot rule. */
const withoutBots = (filters: FilterGroup[]): FilterGroup[] => [...filters, NOT_BOT]

/**
 * A count of `client_error` events through `/metrics/custom`, the one event route that accepts the
 * session-scoped dimensions a source filter becomes (ADR-9); `/metrics/events` would reject them.
 */
function errorQuery(
  period: Period,
  filters: FilterGroup[],
  aggregation: "count" | "unique_count",
  timeGrain: QueryGrain,
  groupBy?: Dimension,
): MetricQuery {
  return {
    route: "custom",
    events: ["client_error"],
    aggregation,
    ...period,
    timeGrain,
    ...(groupBy ? { groupBy: [groupBy] as [Dimension] } : {}),
    filters: withoutBots(filters),
  }
}

/** Errors per bucket at the report's grain. */
export const errorsQuery = (period: Period, filters: FilterGroup[], grain: TimeGrain) =>
  errorQuery(period, filters, "count", grain)

/** People who saw at least one error, per bucket: the sparkline. */
export const errorPeopleQuery = (
  period: Period,
  filters: FilterGroup[],
  grain: TimeGrain = "day",
) => errorQuery(period, filters, "unique_count", grain)

/** People who saw at least one error, each once over the whole period: adding days would not. */
export const wholeRangeErrorPeopleQuery = (period: Period, filters: FilterGroup[]) =>
  errorQuery(period, filters, "unique_count", "none")

const EMPTY: MetricResult = { metric: "", points: [] }
const nth = (results: readonly MetricResult[], index: number) => results[index] ?? EMPTY
const sumOf = (result: MetricResult) => headlineOf(result, { statAggregate: "sum" })
const oneDecimal = (value: number | null) => (value === null ? null : Math.round(value * 10) / 10)

/** One answer over another per bucket; a bucket whose denominator is absent or zero is absent. */
export function perBucket(
  numerator: MetricResult,
  denominator: MetricResult,
  metric: string,
): MetricResult {
  const below = new Map(denominator.points.map((point) => [point.bucket, point.value]))
  const points: MetricPoint[] = []
  for (const point of numerator.points) {
    const value = below.get(point.bucket)
    if (value === undefined || value === 0) continue
    points.push({ bucket: point.bucket, group: {}, value: point.value / value })
  }
  return { metric, points }
}

/** The exact share over the period, never an average of daily shares (ADR-9). */
export function shareOf(part: number | null, whole: number | null): number | null {
  return part === null || !whole ? null : part / whole
}

const sessionCountQuery = (
  period: Period,
  filters: FilterGroup[],
  grain: TimeGrain,
  containsEvent?: string[],
): MetricQuery => ({
  route: "sessions",
  measure: "count",
  ...period,
  timeGrain: grain,
  filters,
  ...(containsEvent ? { containsEvent } : {}),
})

/**
 * Whole sessions with at least one `client_error` (kansoku's IR-14). `/metrics/sessions` already
 * leaves out any session containing a bot event, so these need no `NOT_BOT`.
 */
export const errorSessionsQuery = (period: Period, filters: FilterGroup[], grain: TimeGrain) =>
  sessionCountQuery(period, filters, grain, ["client_error"])

export const ERROR_FIGURES: readonly ReportFigure[] = [
  {
    id: "errors",
    title: "Errors",
    valueKind: "count",
    population: "event",
    queries: (period, filters, grain) => [errorsQuery(period, filters, grain)],
    combine: (results) => ({ series: nth(results, 0), headline: sumOf(nth(results, 0)) }),
    explore: errorsQuery,
  },
  {
    id: "people-affected",
    title: "People affected",
    valueKind: "count",
    population: "event",
    queries: (period, filters) => [
      errorPeopleQuery(period, filters),
      wholeRangeErrorPeopleQuery(period, filters),
    ],
    combine: (results) => ({
      series: nth(results, 0),
      headline: wholeRangeValue(nth(results, 1)),
      caption: "saw at least one error",
    }),
    explore: (period, filters) => errorPeopleQuery(period, filters),
  },
  {
    id: "sessions-with-error",
    title: "Sessions with an error",
    valueKind: "ratio",
    population: "session",
    queries: (period, filters, grain) => [
      errorSessionsQuery(period, filters, grain),
      sessionCountQuery(period, filters, grain),
    ],
    combine: (results) => {
      // A session belongs to the bucket it started in, so the buckets' sums are exact.
      const selected = sumOf(nth(results, 0))
      const sessions = sumOf(nth(results, 1))
      return {
        series: perBucket(nth(results, 0), nth(results, 1), "sessions_with_error"),
        headline: shareOf(selected, sessions),
        ...(selected === null || !sessions
          ? {}
          : {
              caption: `${formatValue(selected, "count")} of ${formatValue(sessions, "count")} sessions`,
            }),
      }
    },
    explore: errorSessionsQuery,
  },
  {
    id: "errors-per-person",
    title: "Errors per person",
    valueKind: "count",
    population: "event",
    queries: (period, filters, grain) => [
      errorsQuery(period, filters, grain),
      errorPeopleQuery(period, filters, grain),
      wholeRangeErrorPeopleQuery(period, filters),
    ],
    combine: (results) => {
      const errors = sumOf(nth(results, 0))
      const people = wholeRangeValue(nth(results, 2))
      return {
        series: perBucket(nth(results, 0), nth(results, 1), "errors_per_person"),
        headline: oneDecimal(errors !== null && people ? errors / people : null),
        caption: "errors per person who saw one",
      }
    },
    explore: errorsQuery,
  },
]

/** Errors per row: monthly buckets reduce exactly by summing, as the page-views column does. */
const ERRORS_COLUMN: BreakdownColumn = {
  label: "Errors",
  valueKind: "count",
  population: "event",
  queries: (period, filters, dimension) => [
    errorQuery(period, filters, "count", "month", dimension),
  ],
  reduce: ([errors]) => reduceResult(errors ?? EMPTY, "sum"),
}

/** People per row, each counted once over the whole period; someone in two rows is in each. */
const PEOPLE_COLUMN: BreakdownColumn = {
  label: "People",
  valueKind: "count",
  population: "event",
  queries: (period, filters, dimension) => [
    errorQuery(period, filters, "unique_count", "none", dimension),
  ],
  reduce: ([people]) => people ?? EMPTY,
}

export const ERROR_BREAKDOWNS: readonly Breakdown[] = [
  {
    id: "error-pages",
    title: "Where errors happen",
    icon: FileWarningIcon,
    subtitle: "Click a row for its report",
    views: [
      {
        id: "pages",
        label: "Pages",
        dimension: "route",
        valueHeader: "Page",
        columns: [ERRORS_COLUMN, PEOPLE_COLUMN],
      },
    ],
  },
  {
    id: "top-errors",
    title: "Top errors",
    icon: BugIcon,
    subtitle: "By their sanitized message or type",
    views: [
      {
        id: "message",
        label: "Message",
        dimension: "prop:message",
        valueHeader: "Message",
        columns: [ERRORS_COLUMN, PEOPLE_COLUMN],
      },
      {
        id: "type",
        label: "Type",
        dimension: "prop:type",
        valueHeader: "Type",
        columns: [ERRORS_COLUMN, PEOPLE_COLUMN],
      },
    ],
  },
]

export type ErrorReportState = "loading" | "never" | "clear" | "errors" | "so-far" | "error"

/**
 * What the report draws below its tiles, from the Errors headline of this period and the one
 * before: neither establishes whether capture is enabled. Partial periods use only the current
 * answer and say so far; complete periods may distinguish a clear period from no history.
 */
export function errorReportState(
  current: number | null | undefined,
  previous: number | null | undefined,
  isPartial = false,
): ErrorReportState {
  if (current === null) return "error"
  if (isPartial) return current === undefined ? "loading" : current === 0 ? "so-far" : "errors"
  if (current === undefined || previous === undefined) return "loading"
  if (!current && !previous) return "never"
  if (!current) return "clear"
  return "errors"
}
