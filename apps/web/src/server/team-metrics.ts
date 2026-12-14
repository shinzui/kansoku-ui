import { acceptsUserFilter, KansokuError, type MetricQuery } from "@kansoku-ui/api"
import type { MeiboDirectory, TeamSelection } from "@kansoku-ui/api/server"

/** kansoku refuses a `user_id` filter beside a `cohort` one (`invalid_metric`). */
const COHORT_DIMENSION = "cohort"

/** Why a figure cannot be computed exactly for a team; the page says so instead (ADR-15). */
export type TeamUnavailableReason =
  | "off"
  | "unavailable"
  | "not_found"
  | "truncated"
  | "empty"
  | "route"
  | "cohort"

const DETAIL: Record<TeamUnavailableReason, string> = {
  off: "This server has no Meibo directory, so it cannot select a team.",
  unavailable: "The Meibo directory could not be read, so the team cannot be selected.",
  not_found: "The directory has no such team in this organization.",
  truncated: "The team has more members than a kansoku query can select exactly.",
  empty: "No member of the team has an analytics ID.",
  route: "This metric does not accept a user selection, so it cannot be shown for a team.",
  cohort: "kansoku cannot combine a team with a cohort filter.",
}

export function teamUnavailable(reason: TeamUnavailableReason): KansokuError {
  return new KansokuError({
    status: reason === "unavailable" ? 503 : reason === "not_found" ? 404 : 422,
    code: "team_unavailable",
    title: "Not available for a team",
    detail: DETAIL[reason],
    retryable: reason === "unavailable",
    parameter: "team",
  })
}

/** Why a query can never take a team, whatever its members: the route or a cohort filter. */
export function teamRefusal(query: MetricQuery): TeamUnavailableReason | null {
  if (!acceptsUserFilter(query.route)) return "route"
  const cohort = query.filters.some((group) =>
    group.terms.some((term) => term.dimension === COHORT_DIMENSION),
  )
  return cohort ? "cohort" : null
}

/** The query narrowed to the selection's members: one more AND group of ORed `user_id in` terms. */
export function narrowToTeam(query: MetricQuery, selection: TeamSelection): MetricQuery {
  const refusal = teamRefusal(query)
  if (refusal !== null) throw teamUnavailable(refusal)
  if (selection.kind === "unavailable") throw teamUnavailable(selection.reason)
  if (selection.kind === "empty") throw teamUnavailable("empty")
  return { ...query, filters: [...query.filters, selection.group] } as MetricQuery
}

/**
 * The metric query for one Meibo team (ADR-17). The browser names only the team; its members'
 * subjects stay on this server, and kansoku learns only analytics IDs. A figure that could not be
 * exact refuses with `team_unavailable` rather than being approximated.
 */
export async function withTeam(
  directory: MeiboDirectory | null,
  query: MetricQuery,
  teamId: string,
): Promise<MetricQuery> {
  const refusal = teamRefusal(query)
  if (refusal !== null) throw teamUnavailable(refusal)
  if (directory === null) throw teamUnavailable("off")
  return narrowToTeam(query, await directory.teamSelection(teamId))
}

/** At most this many team metric requests run against kansoku at once, per process. */
export const MAX_CONCURRENT_TEAM_METRICS = 8

/** A counting semaphore: `run` waits for one of `limit` slots. */
export function createLimiter(limit: number) {
  let running = 0
  const waiting: (() => void)[] = []
  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (running >= limit) await new Promise<void>((resolve) => waiting.push(resolve))
    else running += 1
    try {
      return await task()
    } finally {
      const next = waiting.shift()
      if (next) next()
      else running -= 1
    }
  }
}

/** The process's team-metric limiter (plan: at most 8 teams at once on the server). */
export const teamMetricSlot = createLimiter(MAX_CONCURRENT_TEAM_METRICS)
