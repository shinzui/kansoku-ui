import type { CalendarDate } from "@internationalized/date"
import type { MetricQuery, MetricResult } from "@kansoku-ui/api"
import type { ChartKind, ValueKind } from "@kansoku-ui/charts"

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

export interface OverviewTile {
  id: string
  title: string
  valueKind: ValueKind
  aggregate: "sum" | "average"
  query: (period: Period) => MetricQuery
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
    aggregate: "average",
    query: (period) => ({ route: "sessions", measure: "bounce_rate", ...period, ...daily }),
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

/** One point per group over the whole range: kansoku's acquisition route always buckets. */
export function sumByGroup(result: MetricResult): MetricResult {
  const totals = new Map<string, { group: Record<string, string | null>; value: number }>()
  for (const { group, value } of result.points) {
    const key = JSON.stringify(group)
    const entry = totals.get(key) ?? { group, value: 0 }
    entry.value += value
    totals.set(key, entry)
  }
  return {
    metric: result.metric,
    points: [...totals.values()].map(({ group, value }) => ({ bucket: null, group, value })),
  }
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
    present: sumByGroup,
  },
  {
    id: "lifecycle",
    title: "User lifecycle",
    kind: "column-stacked",
    query: (period) => ({ route: "lifecycle", ...period, ...daily }),
  },
]
