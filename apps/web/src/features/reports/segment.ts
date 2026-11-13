import { z } from "zod"

import { type Breakdown, marketingBreakdowns, WEB_BREAKDOWNS } from "./breakdowns"
import { applyFilters } from "./scope"
import {
  MAX_REPORT_FILTERS,
  REPORT_DIMENSION_IDS,
  REPORT_DIMENSIONS,
  type ReportDimension,
  type ReportFilter,
  type ReportSearch,
  reportSearchSchema,
} from "./search"

/** The tabs a segment page returns to. */
export const REPORT_TAB_IDS = ["web", "marketing", "health"] as const
export type ReportTabId = (typeof REPORT_TAB_IDS)[number]

export const TAB_PATHS: Record<ReportTabId, "/reports" | "/reports/marketing" | "/reports/health"> =
  {
    web: "/reports",
    marketing: "/reports/marketing",
    health: "/reports/health",
  }

/**
 * The segment page's URL: the report's own search plus the one value it is about. `value` is null
 * for "not set" (a visit with no referrer); the router writes it as JSON, so null and a value that
 * looks like a number survive the round trip.
 */
export const segmentSearchSchema = reportSearchSchema.extend({
  dimension: z.enum(REPORT_DIMENSION_IDS).optional().catch(undefined),
  value: z.string().max(512).nullable().optional().catch(undefined),
  tab: z.enum(REPORT_TAB_IDS).optional().catch(undefined),
})
export type SegmentSearch = z.infer<typeof segmentSearchSchema>

export interface Segment {
  filter: ReportFilter
  tab: ReportTabId
}

/** The segment a URL names, or null when it names none. */
export function segmentOf(search: SegmentSearch): Segment | null {
  if (search.dimension === undefined || search.value === undefined) return null
  return {
    filter: { dimension: search.dimension, value: search.value },
    tab: search.tab ?? "web",
  }
}

/** The report's own search, without the segment's keys: what the tabs and chips work with. */
export function reportSearchOf(search: SegmentSearch): ReportSearch {
  const { from, to, filter, measure } = search
  return { from, to, filter, measure }
}

/**
 * The filters with `filter` added, replacing any filter on the same dimension (two values of one
 * dimension select nothing). The oldest filter gives way if the list is full.
 */
export function withFilter(filters: readonly ReportFilter[], filter: ReportFilter): ReportFilter[] {
  const rest = filters.filter((existing) => existing.dimension !== filter.dimension)
  return [...rest, filter].slice(-MAX_REPORT_FILTERS)
}

/** What a segment on `dimension` selects, after "Channel · ". */
export function segmentSelects(dimension: ReportDimension): string {
  switch (dimension) {
    case "entry_page":
      return "visits whose first page was this page"
    case "route":
      return "views of this page"
    case "host":
      return "page views on this site, and visits that started on it"
    case "country_code":
      return "visits from this country"
    case "device_class":
      return "visits on this device"
    case "browser_family":
      return "visits on this browser"
    case "os_family":
      return "visits on this OS"
    default:
      return "visits whose first page came from here"
  }
}

/**
 * The breakdowns of both tabs a segment page shows: every view except those grouped by the
 * segment's own dimension (one row) and those whose every column the filters block; a breakdown
 * left with no view is omitted.
 */
export function segmentBreakdowns(
  dimension: ReportDimension,
  filters: readonly ReportFilter[],
  conversionGoals: readonly string[] = [],
): Breakdown[] {
  return [...WEB_BREAKDOWNS, ...marketingBreakdowns(conversionGoals)].flatMap((breakdown) => {
    const views = breakdown.views.filter(
      (view) =>
        view.dimension !== dimension &&
        view.columns.some(
          (column) => applyFilters(column.population, filters).blocked.length === 0,
        ),
    )
    return views.length > 0 ? [{ ...breakdown, views }] : []
  })
}

/** Whether a breakdown's grouping is a report dimension, so its rows can open a segment page. */
export function isReportDimension(dimension: string): dimension is ReportDimension {
  return dimension in REPORT_DIMENSIONS
}
