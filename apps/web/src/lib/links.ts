import type { ReportSearch } from "@/features/reports/search"

/**
 * One typed builder per route, spread into `<Link {...links.x()}>` or `navigate(links.x())`.
 * Screens use these rather than spelling paths.
 */
export const links = {
  overview: () => ({ to: "/" }) as const,
  /** The Web tab of the Reports page; `search` carries the period and report filters. */
  reports: (search?: ReportSearch) => ({ to: "/reports", search: search ?? {} }) as const,
  /** The Marketing tab, with the same period and filters. */
  reportsMarketing: (search?: ReportSearch) =>
    ({ to: "/reports/marketing", search: search ?? {} }) as const,
  explore: (tabId?: string) =>
    tabId === undefined
      ? ({ to: "/explore" } as const)
      : ({ to: "/explore/$tabId", params: { tabId } } as const),
  cohorts: () => ({ to: "/cohorts" }) as const,
  cohort: (id: string) => ({ to: "/cohorts/$id", params: { id } }) as const,
  savedMetrics: () => ({ to: "/saved-metrics" }) as const,
  /** `from` is the JSON of the `MetricQuery` search form the definition starts from. */
  definitionNew: (from?: string) =>
    ({ to: "/saved-metrics/new", search: from === undefined ? {} : { from } }) as const,
  definition: (id: string) => ({ to: "/saved-metrics/$id", params: { id } }) as const,
  events: () => ({ to: "/events" }) as const,
  event: (name: string) => ({ to: "/events/$name", params: { name } }) as const,
  settings: () => ({ to: "/settings" }) as const,
}
