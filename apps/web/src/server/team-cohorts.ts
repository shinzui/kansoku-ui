import { type Cohort, type KansokuClient, KansokuError, MAX_RELAY_PAGE } from "@kansoku-ui/api"
import type { MeiboDirectory } from "@kansoku-ui/api/server"

import { teamCohortName } from "@/features/cohorts/team-cohort-name"

/**
 * A Meibo team copied into an ordinary static cohort, on request (ADR-17). Kansoku never learns
 * about teams: the cohort is a snapshot of the team's members' subjects, owned like any other
 * static cohort, and it follows the team only when someone refreshes it.
 */

export interface TeamCohortSnapshot {
  cohort: Cohort
  /** kansoku's count of the cohort after the replacement. */
  size: number
  /** When the team's members were read. */
  snapshotAt: string
  /** Whether this request created the cohort, rather than refreshing it. */
  created: boolean
}

export type TeamCohortRefusal = "off" | "unavailable" | "not_found" | "truncated" | "not_static"

const DETAIL: Record<TeamCohortRefusal, string> = {
  off: "This server has no Meibo directory, so it cannot copy a team.",
  unavailable: "The Meibo directory could not be read, so the team was not copied.",
  not_found: "The directory has no such team in this organization.",
  truncated:
    "The team has more members than the directory lists at once, so a copy would be incomplete.",
  not_static:
    "A cohort with this team's name exists and is not a static list, so it was left unchanged. Rename it to copy the team.",
}

export function teamCohortRefused(reason: TeamCohortRefusal): KansokuError {
  return new KansokuError({
    status:
      reason === "unavailable" ? 503 : reason === "not_found" ? 404 : reason === "off" ? 422 : 409,
    code: "team_cohort_refused",
    title: "The team was not copied",
    detail: DETAIL[reason],
    retryable: reason === "unavailable",
    parameter: "team",
  })
}

/** Pages through the cohorts for the first one with exactly this name. */
async function findCohortByName(client: KansokuClient, name: string): Promise<Cohort | null> {
  let after: string | undefined
  for (let page = 0; page < 100; page += 1) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- each page needs the previous cursor
    const listed = await client.cohorts.list({
      first: MAX_RELAY_PAGE,
      ...(after === undefined ? {} : { after }),
    })
    const found = listed.edges.find((edge) => edge.node.definition.name === name)
    if (found) return found.node
    if (!listed.pageInfo.hasNextPage || !listed.pageInfo.endCursor) return null
    after = listed.pageInfo.endCursor
  }
  return null
}

/**
 * Copies a team's members into its static cohort: creates `Meibo team: <handle>` when there is
 * none, and replaces its whole member list either way. A truncated team, or a cohort of that name
 * that is not static, is refused and nothing changes.
 */
export async function snapshotTeamCohort(
  client: KansokuClient,
  directory: MeiboDirectory | null,
  teamId: string,
  now: () => Date = () => new Date(),
): Promise<TeamCohortSnapshot> {
  if (directory === null) throw teamCohortRefused("off")
  let answer: Awaited<ReturnType<MeiboDirectory["teamSubjects"]>>
  try {
    answer = await directory.teamSubjects(teamId)
  } catch {
    throw teamCohortRefused("unavailable")
  }
  if (answer.state !== "ok") throw teamCohortRefused(answer.state)
  if (answer.truncated) throw teamCohortRefused("truncated")
  const snapshotAt = now().toISOString()
  const name = teamCohortName(answer.team.handle)
  const existing = await findCohortByName(client, name)
  if (existing && existing.definition.kind !== "static") throw teamCohortRefused("not_static")
  const cohort = existing ?? (await client.cohorts.create({ name, kind: "static" }))
  const subjects = [...new Set(answer.subjects)].toSorted()
  const { size } = await client.cohorts.replaceMembers(cohort.id, subjects)
  return { cohort, size, snapshotAt, created: existing === null }
}
