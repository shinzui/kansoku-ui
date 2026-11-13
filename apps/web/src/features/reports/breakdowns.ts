import type { Dimension, FilterGroup, MetricQuery, MetricResult } from "@kansoku-ui/api"
import { reduceResult, type ValueKind, weightedReduceByGroup } from "@kansoku-ui/charts"
import {
  AppWindowIcon,
  FileTextIcon,
  GlobeIcon,
  LinkIcon,
  type LucideIcon,
  MonitorSmartphoneIcon,
  Share2Icon,
} from "lucide-react"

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
  /** Explains an empty result after a view applies its sample threshold. */
  emptyNotice?: string
}

export interface Breakdown {
  id: string
  title: string
  icon: LucideIcon
  /** Under the title, for example what a row is. */
  subtitle?: string
  views: BreakdownView[]
  /** Too many columns for half a page: spans the whole row of a two-column grid. */
  wide?: boolean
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

/**
 * People who viewed a page, each counted once over the whole period (kansoku's `timeGrain=none`,
 * IR-4), per row. Someone in two rows (two browsers, two pages) is counted in each, so the column
 * does not add up to the Visitors tile.
 */
export const VISITORS_COLUMN: BreakdownColumn = {
  label: "Visitors",
  valueKind: "count",
  population: "event",
  queries: (period, filters, dimension) => [
    {
      route: "custom",
      events: ["page_view"],
      aggregation: "unique_count",
      ...period,
      timeGrain: "none",
      groupBy: [dimension],
      filters,
    },
  ],
  // Already one point per row for the whole period.
  reduce: ([visitors]) => visitors ?? EMPTY,
}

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

export const SESSION_LENGTH_COLUMN: BreakdownColumn = {
  label: "Session length",
  valueKind: "seconds",
  population: "session",
  queries: (period, filters, dimension) => [
    {
      route: "sessions",
      measure: "average_duration_seconds",
      ...grouped(period, filters, dimension),
    },
    { route: "sessions", measure: "count", ...grouped(period, filters, dimension) },
  ],
  reduce: ([length, sessions]) => weightedReduceByGroup(length ?? EMPTY, sessions ?? EMPTY),
}

/**
 * People whose visits came from a source, each counted once over the whole period (kansoku's
 * acquisition `users` at `timeGrain=none`, IR-4). A person who came from two sources is in both
 * rows, so the column does not add up to the Visitors tile.
 */
export const ACQUISITION_VISITORS_COLUMN: BreakdownColumn = {
  label: "Visitors",
  valueKind: "count",
  population: "session",
  queries: (period, filters, dimension) => [
    {
      route: "acquisition",
      measure: "users",
      ...grouped(period, filters, dimension),
      timeGrain: "none",
    },
  ],
  // Already one point per row for the whole period.
  reduce: ([visitors]) => visitors ?? EMPTY,
}

/** How visits from one source behave: who came, how often, bounced, and how long they stayed. */
const ACQUISITION_COLUMNS = [
  ACQUISITION_VISITORS_COLUMN,
  SESSIONS_COLUMN,
  BOUNCE_RATE_COLUMN,
  SESSION_LENGTH_COLUMN,
]

/**
 * People who reached a conversion goal, and their share, by the source of their first visit in
 * the period (kansoku's acquisition conversions, IR-5): each converting person counts once, toward
 * the visit kansoku chose for them, so a row's rate is exact over the period. None without a goal.
 */
export function conversionColumns(goals: readonly string[]): BreakdownColumn[] {
  if (goals.length === 0) return []
  const queries =
    (measure: "converted_users" | "conversion_rate") =>
    (period: Period, filters: FilterGroup[], dimension: Dimension): MetricQuery[] => [
      {
        route: "acquisition",
        measure,
        conversionEvents: [...goals],
        ...grouped(period, filters, dimension),
        timeGrain: "none",
      },
    ]
  return [
    {
      label: "Converted",
      valueKind: "count",
      population: "session",
      queries: queries("converted_users"),
      reduce: ([converted]) => converted ?? EMPTY,
    },
    {
      label: "Conversion rate",
      valueKind: "ratio",
      population: "session",
      queries: queries("conversion_rate"),
      reduce: ([rate]) => rate ?? EMPTY,
    },
  ]
}

/** The Marketing tab's tables, with conversion columns for the account's conversion goals. */
export function marketingBreakdowns(goals: readonly string[]): Breakdown[] {
  const columns = [...ACQUISITION_COLUMNS, ...conversionColumns(goals)]
  const sourceView = (id: string, label: string, dimension: Dimension): BreakdownView => ({
    id,
    label,
    dimension,
    valueHeader: label,
    columns,
  })
  const wide = goals.length > 0
  return [
    {
      id: "channels",
      title: "Channels",
      icon: Share2Icon,
      subtitle: "Visits by where their first page came from",
      views: [sourceView("channel", "Channel", "channel")],
      wide,
    },
    {
      id: "sources",
      title: "Sources",
      icon: LinkIcon,
      subtitle: "Click a row for its report",
      wide,
      views: [
        sourceView("referrer", "Referrer", "referrer_host"),
        sourceView("utm-source", "UTM source", "utm_source"),
        sourceView("utm-medium", "UTM medium", "utm_medium"),
        sourceView("utm-campaign", "UTM campaign", "utm_campaign"),
        sourceView("landing", "Landing page", "entry_page"),
      ],
    },
  ]
}

/** The Marketing tables before any conversion goal is known. */
export const MARKETING_BREAKDOWNS: readonly Breakdown[] = marketingBreakdowns([])

/**
 * Traffic per site (URL host) of an account that serves several (IR-2). Page views and visitors
 * are counted on the site of each page, sessions on the site of the visit's first page, so a visit
 * that crosses sites counts toward the first. A person on two sites is in both rows, so the rows
 * do not add up to the Visitors tile; the table has no total, and its bars compare rows.
 */
export const SITES_BREAKDOWN: Breakdown = {
  id: "sites",
  title: "Sites",
  icon: AppWindowIcon,
  subtitle:
    "A visit counts under the site of its first page; a person on two sites is in both rows",
  // Host names are long: a third of the row would clip the last column.
  wide: true,
  views: [
    {
      id: "site",
      label: "Site",
      dimension: "host",
      valueHeader: "Site",
      columns: [VISITORS_COLUMN, SESSIONS_COLUMN, PAGE_VIEWS_COLUMN],
    },
  ],
}

export const WEB_BREAKDOWNS: readonly Breakdown[] = [
  SITES_BREAKDOWN,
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
        columns: [VISITORS_COLUMN, PAGE_VIEWS_COLUMN],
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
        columns: [VISITORS_COLUMN, SESSIONS_COLUMN, PAGE_VIEWS_COLUMN],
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
        columns: [VISITORS_COLUMN, SESSIONS_COLUMN, PAGE_VIEWS_COLUMN],
      },
      {
        id: "browser",
        label: "Browser",
        dimension: "browser_family",
        valueHeader: "Browser",
        columns: [VISITORS_COLUMN, SESSIONS_COLUMN, PAGE_VIEWS_COLUMN],
      },
      {
        id: "os",
        label: "OS",
        dimension: "os_family",
        valueHeader: "OS",
        columns: [VISITORS_COLUMN, SESSIONS_COLUMN, PAGE_VIEWS_COLUMN],
      },
    ],
  },
]
