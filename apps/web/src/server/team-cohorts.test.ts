import {
  type Cohort,
  type CohortDefinition,
  type KansokuClient,
  KansokuError,
} from "@kansoku-ui/api"
import type { MeiboDirectory, TeamSubjectsAnswer } from "@kansoku-ui/api/server"
import { describe, expect, it } from "vitest"

import { teamCohortName, teamHandleOf } from "@/features/cohorts/team-cohort-name"

import { snapshotTeamCohort } from "./team-cohorts"

const ENGINEERING = { id: "team_00eng", handle: "engineering", displayName: "Engineering" }
const NOW = () => new Date("2026-12-14T08:00:00Z")

/** An in-memory cohorts resource, paged two at a time so the name search walks pages. */
function fakeClient(initial: Cohort[] = []) {
  const cohorts = [...initial]
  const members = new Map<string, string[]>()
  const client = {
    cohorts: {
      list: async ({ after }: { first?: number; after?: string } = {}) => {
        const start = after === undefined ? 0 : Number(after)
        const page = cohorts.slice(start, start + 2)
        const end = start + page.length
        return {
          edges: page.map((node, index) => ({ node, cursor: String(start + index + 1) })),
          pageInfo: {
            hasNextPage: end < cohorts.length,
            hasPreviousPage: start > 0,
            startCursor: String(start),
            endCursor: String(end),
          },
        }
      },
      create: async (definition: CohortDefinition) => {
        const cohort: Cohort = {
          id: `c${cohorts.length + 1}`,
          definition,
          createdAt: "2026-12-14T00:00:00Z",
          updatedAt: "2026-12-14T00:00:00Z",
        }
        cohorts.push(cohort)
        return cohort
      },
      replaceMembers: async (id: string, userIds: string[]) => {
        members.set(id, userIds)
        return { size: userIds.length }
      },
    },
  } as unknown as KansokuClient
  return { client, cohorts, members }
}

function directoryWith(answer: TeamSubjectsAnswer | Error): MeiboDirectory {
  return {
    teamSubjects: async () => {
      if (answer instanceof Error) throw answer
      return answer
    },
  } as unknown as MeiboDirectory
}

const cohortNamed = (id: string, name: string, kind: "static" | "behavioural"): Cohort => ({
  id,
  definition: { name, kind },
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
})

async function refusal(promise: Promise<unknown>): Promise<KansokuError> {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  )
  if (!(error instanceof KansokuError)) throw new Error("expected a KansokuError")
  return error
}

const ok = (subjects: string[], truncated = false): TeamSubjectsAnswer => ({
  state: "ok",
  team: ENGINEERING,
  subjects,
  truncated,
})

describe("teamCohortName", () => {
  it("names a team's cohort by its handle and reads it back", () => {
    expect(teamCohortName("engineering")).toBe("Meibo team: engineering")
    expect(teamHandleOf("Meibo team: engineering")).toBe("engineering")
    expect(teamHandleOf("Meibo team: ")).toBeNull()
    expect(teamHandleOf("Engineering")).toBeNull()
  })
})

describe("snapshotTeamCohort", () => {
  it("creates the team's static cohort with its members, sorted and once each", async () => {
    const { client, cohorts, members } = fakeClient([cohortNamed("x", "Other", "static")])
    const result = await snapshotTeamCohort(
      client,
      directoryWith(ok(["user_b", "user_a", "user_b"])),
      ENGINEERING.id,
      NOW,
    )
    expect(result.created).toBe(true)
    expect(result.size).toBe(2)
    expect(result.snapshotAt).toBe("2026-12-14T08:00:00.000Z")
    expect(result.cohort.definition).toEqual({ name: "Meibo team: engineering", kind: "static" })
    expect(cohorts).toHaveLength(2)
    expect(members.get(result.cohort.id)).toEqual(["user_a", "user_b"])
  })

  it("refreshes an existing team cohort found on a later page, replacing its members", async () => {
    const existing = cohortNamed("c9", "Meibo team: engineering", "static")
    const { client, cohorts, members } = fakeClient([
      cohortNamed("a", "A", "static"),
      cohortNamed("b", "B", "behavioural"),
      cohortNamed("c", "C", "static"),
      existing,
    ])
    members.set("c9", ["user_old"])
    const result = await snapshotTeamCohort(client, directoryWith(ok(["user_a"])), ENGINEERING.id)
    expect(result.created).toBe(false)
    expect(result.cohort.id).toBe("c9")
    expect(cohorts).toHaveLength(4)
    expect(members.get("c9")).toEqual(["user_a"])
  })

  it("refuses, and changes nothing, when a cohort of that name is not static", async () => {
    const { client, cohorts, members } = fakeClient([
      cohortNamed("c1", "Meibo team: engineering", "behavioural"),
    ])
    const error = await refusal(
      snapshotTeamCohort(client, directoryWith(ok(["user_a"])), ENGINEERING.id),
    )
    expect(error.code).toBe("team_cohort_refused")
    expect(error.status).toBe(409)
    expect(error.detail).toContain("not a static list")
    expect(cohorts).toHaveLength(1)
    expect(members.size).toBe(0)
  })

  it("refuses a truncated team, so a copy is never silently incomplete", async () => {
    const { client, cohorts } = fakeClient()
    const error = await refusal(
      snapshotTeamCohort(client, directoryWith(ok(["user_a"], true)), ENGINEERING.id),
    )
    expect(error.code).toBe("team_cohort_refused")
    expect(error.detail).toContain("incomplete")
    expect(cohorts).toHaveLength(0)
  })

  it("refuses without a directory, for an unknown team, and when Meibo cannot be read", async () => {
    const { client } = fakeClient()
    expect((await refusal(snapshotTeamCohort(client, null, ENGINEERING.id))).status).toBe(422)
    const unknown = await refusal(
      snapshotTeamCohort(client, directoryWith({ state: "not_found" }), "team_00nobody"),
    )
    expect(unknown.status).toBe(404)
    const down = await refusal(
      snapshotTeamCohort(client, directoryWith(new Error("down")), ENGINEERING.id),
    )
    expect(down.status).toBe(503)
    expect(down.retryable).toBe(true)
  })
})
