import type { FilterGroup } from "@kansoku-ui/api"

import { REPORT_DIMENSIONS, type ReportDimension, type ReportFilter } from "./search"

/**
 * What a figure's queries count. kansoku filters a session by its first page view (the sessions
 * and acquisition routes) but an event by that event's own request (page-views, users, custom);
 * `both` is a figure that combines the two, and so honours only what both honour. `conversion` is
 * a key event's people (ADR-10): conversions are often sent from a server with no device, country
 * or referrer, so until kansoku attributes them to the visit's first touch (IR-5) it honours none.
 */
export type Population = "session" | "event" | "both" | "conversion"

/**
 * Whether a filter on `dimension` means what its chip says on a figure of `population`. Device,
 * browser, OS and country are the same on every event of a visit, so every population honours
 * them. A source (channel, referrer, UTM, entry page) is a session's first touch: on page views it
 * would select only the landing page. A page (`route`) is an event's own; on sessions kansoku would
 * read it as the first page, which `entry_page` already says.
 */
export function honours(population: Population, dimension: ReportDimension): boolean {
  if (population === "conversion") return false
  switch (REPORT_DIMENSIONS[dimension].kind) {
    case "visit":
      return true
    case "acquisition":
      return population === "session"
    case "page":
      return population === "event"
  }
}

/** One kansoku filter group for one report filter: `eq`, or `unset` for "not set". */
export function filterGroupOf(filter: ReportFilter): FilterGroup {
  return {
    terms: [
      filter.value === null
        ? { dimension: filter.dimension, op: "unset" }
        : { dimension: filter.dimension, op: "eq", value: filter.value },
    ],
  }
}

/** The filter groups a figure of `population` applies, and the report filters it cannot honour. */
export function applyFilters(
  population: Population,
  filters: readonly ReportFilter[],
): { filters: FilterGroup[]; blocked: ReportFilter[] } {
  const honoured = filters.filter((filter) => honours(population, filter.dimension))
  return {
    filters: honoured.map(filterGroupOf),
    blocked: filters.filter((filter) => !honours(population, filter.dimension)),
  }
}

/** Why a figure says "Not available": shown in its tooltip and read by screen readers. */
export function blockedReason(population: Population, filter: ReportFilter): string {
  if (population === "conversion") {
    return "Key events are not filtered: kansoku filters each event by its own request, and conversions are often sent from a server."
  }
  const label = REPORT_DIMENSIONS[filter.dimension].label
  if (REPORT_DIMENSIONS[filter.dimension].kind === "page") {
    return `kansoku reads a ${label} filter on sessions as their first page; use Entry page instead.`
  }
  return population === "both"
    ? `This number combines page views with sessions, and kansoku filters each page view by its own request, so a ${label} filter would keep only landing pages.`
    : `kansoku filters this number by each event's own request, not by the visit's first page, so a ${label} filter would keep only landing pages.`
}
