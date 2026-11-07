import type { CalendarDate } from "@internationalized/date"
import type { MetricQuery, MetricResult } from "@kansoku-ui/api"
import {
  type ChartKind,
  headlineOf,
  reduceResult,
  type ValueKind,
  weightedReduce,
} from "@kansoku-ui/charts"

const DAYS = 30

export interface Period {
  from: CalendarDate
  to: CalendarDate
}

/** The last thirty closed days and the thirty before: users require closed days, so all do. */
export function overviewRange(today: CalendarDate): { current: Period; previous: Period } {
  const from = today.subtract({ days: DAYS })
  return {
    current: { from, to: today },
    previous: { from: from.subtract({ days: DAYS }), to: from },
  }
}

interface OverviewTileBase {
  id: string
  title: string
  valueKind: ValueKind
  query: (period: Period) => MetricQuery
}

export type OverviewTile = OverviewTileBase &
  (
    | { aggregate: "sum" | "average" }
    | { aggregate: "session-weighted"; weightQuery: (period: Period) => MetricQuery }
  )

export function overviewTileQueries(tile: OverviewTile, period: Period): MetricQuery[] {
  return tile.aggregate === "session-weighted"
    ? [tile.query(period), tile.weightQuery(period)]
    : [tile.query(period)]
}

export function combineOverviewTile(
  tile: OverviewTile,
  results: readonly MetricResult[],
): { series: MetricResult; headline: number | null } {
  const series = results[0] ?? { metric: tile.id, points: [] }
  const headline =
    tile.aggregate === "session-weighted"
      ? results[1]
        ? weightedReduce(series, results[1])
        : null
      : headlineOf(series, { statAggregate: tile.aggregate, valueKind: tile.valueKind })
  return { series, headline }
}

const daily = { timeGrain: "day" as const, filters: [] }

export const OVERVIEW_TILES: readonly OverviewTile[] = [
  {
    id: "events",
    title: "Events",
    valueKind: "count",
    aggregate: "sum",
    query: (period) => ({ route: "events", ...period, ...daily }),
  },
  {
    id: "users",
    title: "Active users",
    valueKind: "count",
    aggregate: "average",
    query: (period) => ({ route: "users", window: "calendar", ...period, ...daily }),
  },
  {
    id: "page-views",
    title: "Page views",
    valueKind: "count",
    aggregate: "sum",
    query: (period) => ({ route: "page-views", ...period, ...daily }),
  },
  {
    id: "sessions",
    title: "Sessions",
    valueKind: "count",
    aggregate: "sum",
    query: (period) => ({ route: "sessions", measure: "count", ...period, ...daily }),
  },
  {
    id: "bounce-rate",
    title: "Bounce rate",
    valueKind: "ratio",
    aggregate: "session-weighted",
    query: (period) => ({ route: "sessions", measure: "bounce_rate", ...period, ...daily }),
    weightQuery: (period) => ({ route: "sessions", measure: "count", ...period, ...daily }),
  },
  {
    id: "revenue",
    title: "Revenue",
    valueKind: "amount",
    aggregate: "sum",
    query: (period) => ({ route: "revenue", ...period, ...daily }),
  },
]

export interface OverviewPanel {
  id: string
  title: string
  kind: ChartKind
  query: (period: Period) => MetricQuery
  /** A presentation of the answer; the query itself is what "Open in explorer" carries. */
  present?: (result: MetricResult) => MetricResult
}

export const OVERVIEW_PANELS: readonly OverviewPanel[] = [
  {
    id: "events-by-name",
    title: "Events by name",
    kind: "column-stacked",
    query: (period) => ({ route: "events", ...period, ...daily, groupBy: ["event_name"] }),
  },
  {
    id: "acquisition",
    title: "Sessions by channel",
    kind: "bar",
    query: (period) => ({
      route: "acquisition",
      measure: "sessions",
      ...period,
      timeGrain: "month",
      filters: [],
      groupBy: ["channel"],
    }),
    // One point per group over the whole range: kansoku's acquisition route always buckets.
    present: (result) => reduceResult(result, "sum"),
  },
  {
    id: "lifecycle",
    title: "User lifecycle",
    kind: "diverging",
    query: (period) => ({ route: "lifecycle", ...period, ...daily }),
  },
]
