import type { Dimension, FilterGroup, MetricQuery, MetricResult } from "@kansoku-ui/api"
import { reduceResult, type ValueKind, weightedReduceByGroup } from "@kansoku-ui/charts"
import { FileTextIcon, GlobeIcon, type LucideIcon, MonitorSmartphoneIcon } from "lucide-react"

import type { Population } from "./scope"
import type { Period } from "./search"

/**
 * One column of a breakdown: its queries grouped by the view's dimension for one period and the
 * filters its population honours, and how their answers reduce to one point per group.
 */
export interface BreakdownColumn {
  label: string
  valueKind: ValueKind
  population: Population
  queries: (period: Period, filters: FilterGroup[], dimension: Dimension) => MetricQuery[]
  reduce: (results: MetricResult[]) => MetricResult
}

/** One way of slicing a breakdown, chosen with the panel's own toggle. */
export interface BreakdownView {
  id: string
  label: string
  dimension: Dimension
  /** The first column's header. */
  valueHeader: string
  columns: BreakdownColumn[]
  /** Shown instead of a table when every value is null, with the reason. */
  allNullNotice?: string
}

export interface Breakdown {
  id: string
  title: string
  icon: LucideIcon
  views: BreakdownView[]
}

const EMPTY: MetricResult = { metric: "", points: [] }

// Grouped answers at a monthly grain have few buckets per group, well under kansoku's 10,000
// points, and reduce exactly: counts by summing, rates weighted by sessions.
const grouped = (period: Period, filters: FilterGroup[], dimension: Dimension) => ({
  ...period,
  timeGrain: "month" as const,
  groupBy: [dimension] as [Dimension],
  filters,
})

export const SESSIONS_COLUMN: BreakdownColumn = {
  label: "Sessions",
  valueKind: "count",
  population: "session",
  queries: (period, filters, dimension) => [
    { route: "sessions", measure: "count", ...grouped(period, filters, dimension) },
  ],
  reduce: ([sessions]) => reduceResult(sessions ?? EMPTY, "sum"),
}

export const PAGE_VIEWS_COLUMN: BreakdownColumn = {
  label: "Page views",
  valueKind: "count",
  population: "event",
  queries: (period, filters, dimension) => [
    { route: "page-views", ...grouped(period, filters, dimension) },
  ],
  reduce: ([views]) => reduceResult(views ?? EMPTY, "sum"),
}

export const BOUNCE_RATE_COLUMN: BreakdownColumn = {
  label: "Bounce rate",
  valueKind: "ratio",
  population: "session",
  queries: (period, filters, dimension) => [
    { route: "sessions", measure: "bounce_rate", ...grouped(period, filters, dimension) },
    { route: "sessions", measure: "count", ...grouped(period, filters, dimension) },
  ],
  reduce: ([rate, sessions]) => weightedReduceByGroup(rate ?? EMPTY, sessions ?? EMPTY),
}

export const WEB_BREAKDOWNS: readonly Breakdown[] = [
  {
    id: "pages",
    title: "Pages",
    icon: FileTextIcon,
    views: [
      {
        id: "top",
        label: "Top",
        dimension: "route",
        valueHeader: "Page",
        columns: [PAGE_VIEWS_COLUMN],
      },
      {
        id: "entry",
        label: "Entry",
        dimension: "entry_page",
        valueHeader: "Entry page",
        columns: [SESSIONS_COLUMN, BOUNCE_RATE_COLUMN],
      },
      {
        id: "exit",
        label: "Exit",
        dimension: "exit_page",
        valueHeader: "Exit page",
        columns: [SESSIONS_COLUMN],
      },
    ],
  },
  {
    id: "locations",
    title: "Locations",
    icon: GlobeIcon,
    views: [
      {
        id: "country",
        label: "Country",
        dimension: "country_code",
        valueHeader: "Country",
        columns: [SESSIONS_COLUMN, PAGE_VIEWS_COLUMN],
        allNullNotice: "No country data: the kansoku operator has not enabled the country lookup.",
      },
    ],
  },
  {
    id: "devices",
    title: "Devices",
    icon: MonitorSmartphoneIcon,
    views: [
      {
        id: "device",
        label: "Device",
        dimension: "device_class",
        valueHeader: "Device",
        columns: [SESSIONS_COLUMN, PAGE_VIEWS_COLUMN],
      },
      {
        id: "browser",
        label: "Browser",
        dimension: "browser_family",
        valueHeader: "Browser",
        columns: [SESSIONS_COLUMN, PAGE_VIEWS_COLUMN],
      },
      {
        id: "os",
        label: "OS",
        dimension: "os_family",
        valueHeader: "OS",
        columns: [SESSIONS_COLUMN, PAGE_VIEWS_COLUMN],
      },
    ],
  },
]
