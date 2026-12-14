import type { ReportDimension, ReportSearch } from "@/features/reports/search"
import type { ReportTabId } from "@/features/reports/segment"
import type { TeamsSearch } from "@/features/teams/search"
import type { UsersSearch } from "@/features/users/directory/search"
import type { ProfileSearch } from "@/features/users/profile/search"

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
  /** The Health tab: JavaScript errors and web vitals, with the same period and filters. */
  reportsHealth: (search?: ReportSearch) =>
    ({ to: "/reports/health", search: search ?? {} }) as const,
  /** The page about one value of a report dimension, returning to `tab`. */
  reportSegment: ({
    dimension,
    value,
    tab,
    search,
  }: {
    dimension: ReportDimension
    value: string | null
    tab: ReportTabId
    search?: ReportSearch
  }) => ({ to: "/reports/segment", search: { ...search, dimension, value, tab } }) as const,
  explore: (tabId?: string) =>
    tabId === undefined
      ? ({ to: "/explore" } as const)
      : ({ to: "/explore/$tabId", params: { tabId } } as const),
  /** The Insights library of saved analyses. */
  insights: () => ({ to: "/insights" }) as const,
  /** One saved analysis: opening it makes a linked Explorer tab. The link people share. */
  insight: (id: string) => ({ to: "/insights/$id", params: { id } }) as const,
  /** The Users directory; `search` carries the period, trait filters and table state. */
  users: (search?: UsersSearch) => ({ to: "/users", search: search ?? {} }) as const,
  /** One identified user's profile; `search` carries the history's filters and page. */
  user: (userId: string, search?: ProfileSearch) =>
    ({ to: "/users/$userId", params: { userId }, search: search ?? {} }) as const,
  /** Meibo teams (ADR-17); `search` carries the period and the compared measure. */
  teams: (search?: TeamsSearch) => ({ to: "/teams", search: search ?? {} }) as const,
  team: (teamId: string, search?: TeamsSearch) =>
    ({ to: "/teams/$teamId", params: { teamId }, search: search ?? {} }) as const,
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
