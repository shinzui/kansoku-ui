import {
  acceptsSessionDimensions,
  type FilterGroup,
  type MetricQuery,
  sessionDimension,
} from "@kansoku-ui/api"

import { REPORT_DIMENSIONS, type ReportDimension, type ReportFilter } from "./search"

/**
 * What a figure's queries count. kansoku filters a session by its first page view (the sessions
 * and acquisition routes) but an event by that event's own request (page-views, users, custom);
 * `both` is a figure that combines the two, and so honours only what both honour. `conversion` is
 * a key event's people (ADR-10): under a filter they are credited to their first visit in the
 * period (kansoku's acquisition conversions, IR-5), so it honours what sessions honour, and a
 * conversion sent from a server still counts toward the visit's source.
 */
export type Population = "session" | "event" | "both" | "conversion"

/**
 * Whether a filter on `dimension` means what its chip says on a figure of `population`. Device,
 * browser, OS and country are the same on every event of a visit, so every population honours
 * them. A source (channel, referrer, UTM, entry page) is a session's first touch: sessions honour
 * it directly, and events through kansoku's session-scoped form (`session:channel`, IR-9), which
 * `scopeQuery` sends. A page (`route`) is an event's own; on sessions kansoku would read it as the
 * first page, which `entry_page` already says. A site (`host`) is honoured everywhere: an event is
 * counted under its own site and a session under the site of its first page, which is what a reader
 * of one site means, though a visit that crosses sites counts toward the first only.
 */
export function honours(population: Population, dimension: ReportDimension): boolean {
  switch (REPORT_DIMENSIONS[dimension].kind) {
    case "visit":
    case "acquisition":
    case "site":
      return true
    case "page":
      return population === "event"
  }
}

const isAcquisition = (dimension: string) =>
  dimension in REPORT_DIMENSIONS &&
  REPORT_DIMENSIONS[dimension as ReportDimension].kind === "acquisition"

/**
 * A query as kansoku must receive it: on page views, users and custom, a filter on a source
 * becomes the same filter on the visit (`channel` → `session:channel`), so it selects every event
 * of the visits from that source rather than only their landing page. The sessions and
 * acquisition routes already read a source as the visit's, and reject the `session:` form. A site
 * stays the event's own (`host`, never `session:host`), so page views count where they happened.
 */
export function scopeQuery(query: MetricQuery): MetricQuery {
  if (!acceptsSessionDimensions(query.route)) return query
  if (!query.filters.some((group) => group.terms.some((term) => isAcquisition(term.dimension)))) {
    return query
  }
  return {
    ...query,
    filters: query.filters.map((group) => ({
      ...group,
      terms: group.terms.map((term) =>
        isAcquisition(term.dimension)
          ? { ...term, dimension: sessionDimension(term.dimension as ReportDimension) }
          : term,
      ),
    })),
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
    return "Under a filter, key events are credited to the visit that brought the person, and kansoku cannot credit a visit to a page it did not start on; use Entry page instead."
  }
  const label = REPORT_DIMENSIONS[filter.dimension].label
  return population === "both"
    ? `This number combines page views with sessions, and kansoku reads a ${label} filter on sessions as their first page; use Entry page instead.`
    : `kansoku reads a ${label} filter on sessions as their first page; use Entry page instead.`
}
