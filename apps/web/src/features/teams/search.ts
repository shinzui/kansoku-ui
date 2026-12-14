import type { CalendarDate } from "@internationalized/date"
import { type MetricQuery, type QueryGrain, WHOLE_RANGE } from "@kansoku-ui/api"
import { z } from "zod"

import { type Period, type ResolvedPeriod, resolvePeriod } from "@/features/reports/search"

/** What a team page measures; each is exact for a team (ADR-15), on a route that takes `user_id`. */
export const TEAM_MEASURES = ["sessions", "page-views", "users"] as const
export type TeamMeasure = (typeof TEAM_MEASURES)[number]

export const TEAM_MEASURE_LABELS: Record<TeamMeasure, string> = {
  sessions: "Sessions",
  "page-views": "Page views",
  users: "Active users",
}

/** The URL of `/teams` and `/teams/$teamId`: the period and the measure the chart compares. */
export const teamsSearchSchema = z.object({
  from: z.string().max(10).optional().catch(undefined),
  to: z.string().max(10).optional().catch(undefined),
  measure: z.enum(TEAM_MEASURES).optional().catch(undefined),
})
export type TeamsSearch = z.infer<typeof teamsSearchSchema>

/** Complete UTC days, the last 30 by default, as the Users page reads them. */
export function resolveTeamsPeriod(search: TeamsSearch, today: CalendarDate): ResolvedPeriod {
  return resolvePeriod(search, today, "closed-days")
}

/** One measure over the period, before the server adds the team. */
export function measureQuery(
  measure: TeamMeasure,
  period: Period,
  timeGrain: QueryGrain = WHOLE_RANGE,
  extra: Partial<Pick<MetricQuery, "groupBy">> = {},
): MetricQuery {
  const common = { from: period.from, to: period.to, timeGrain, filters: [], ...extra }
  return (
    measure === "sessions"
      ? { route: "sessions", measure: "count", ...common }
      : { route: measure, ...common }
  ) as MetricQuery
}

/** One figure for the whole period: the sum of an unbucketed answer's points. */
export function totalOf(points: readonly { value: number }[]): number {
  return points.reduce((sum, point) => sum + point.value, 0)
}
