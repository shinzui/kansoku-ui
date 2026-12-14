// @vitest-environment node
import { parseDate } from "@internationalized/date"
import type { MetricQuery } from "@kansoku-ui/api"
import {
  createMeiboDirectory,
  MAX_USER_IDS_PER_TERM,
  type MeiboDirectory,
  type TeamSubjectsAnswer,
  teamSelectionOf,
  userIdGroup,
} from "@kansoku-ui/api/server"
import { createFakeMeibo, MEIBO_SUBJECTS } from "@kansoku-ui/testing"
import { describe, expect, it } from "vitest"

import { createLimiter, withTeam } from "./team-metrics"

const subjects = (count: number) =>
  Array.from({ length: count }, (_, index) => `user_${String(index).padStart(26, "0")}`)
const team = { id: "team_00eng", handle: "engineering", displayName: "Engineering" }
const ok = (count: number, truncated = false): TeamSubjectsAnswer => ({
  state: "ok",
  team,
  subjects: subjects(count),
  truncated,
})

const termSizes = (count: number) => {
  const selection = teamSelectionOf(ok(count))
  return selection.kind === "selection"
    ? selection.group.terms.map((term) => term.value.length)
    : selection.kind
}
const query = (route: string, filters: MetricQuery["filters"] = []) =>
  ({
    route,
    from: parseDate("2026-11-01"),
    to: parseDate("2026-11-30"),
    timeGrain: "none",
    filters,
  }) as MetricQuery
const reasonOf = (promise: Promise<unknown>) =>
  promise.then(
    () => "accepted",
    (error: { code: string; detail: string }) => `${error.code}: ${error.detail}`,
  )

describe("userIdGroup and teamSelectionOf", () => {
  it("chunks a team into ORed user_id in terms of at most 20 IDs", () => {
    expect(MAX_USER_IDS_PER_TERM).toBe(20)
    expect(termSizes(0)).toBe("empty")
    expect(termSizes(1)).toEqual([1])
    expect(termSizes(20)).toEqual([20])
    expect(termSizes(21)).toEqual([20, 1])
    expect(termSizes(100)).toEqual([20, 20, 20, 20, 20])
  })

  it("refuses more than 100 members, or a team the directory truncated", () => {
    expect(teamSelectionOf(ok(101))).toEqual({ kind: "unavailable", reason: "truncated" })
    expect(teamSelectionOf(ok(3, true))).toEqual({ kind: "unavailable", reason: "truncated" })
  })

  it("passes on the directory's own refusals", () => {
    expect(teamSelectionOf({ state: "not_found" })).toEqual({
      kind: "unavailable",
      reason: "not_found",
    })
    expect(teamSelectionOf({ state: "unavailable" })).toEqual({
      kind: "unavailable",
      reason: "unavailable",
    })
  })

  it("selects every subject exactly once, in a stable order", () => {
    const shuffled = [...subjects(45)].toReversed()
    const group = userIdGroup([...shuffled, shuffled[0] as string])
    const all = group?.terms.flatMap((term) => term.value) ?? []
    expect(all).toEqual(subjects(45))
    expect(group?.terms.every((term) => term.dimension === "user_id" && term.op === "in")).toBe(
      true,
    )
  })
})

describe("withTeam", () => {
  const fake = createFakeMeibo()
  const directory = (): MeiboDirectory =>
    createMeiboDirectory({
      config: {
        baseUrl: "http://meibo.test",
        tokenUrl: "http://meibo.test/oauth/token",
        clientId: fake.clientId,
        clientSecret: fake.clientSecret,
        organization: "tan",
      },
      fetch: fake.fetch,
    })

  it("adds the team's members as one more AND group, the page's filters unchanged", async () => {
    const own = { terms: [{ dimension: "host", op: "eq" as const, value: "labs" }] }
    const narrowed = await withTeam(directory(), query("sessions", [own]), "team_00eng")
    expect(narrowed.filters).toEqual([
      own,
      {
        terms: [
          {
            dimension: "user_id",
            op: "in",
            value: [MEIBO_SUBJECTS.ada, MEIBO_SUBJECTS.grace].toSorted(),
          },
        ],
      },
    ])
  })

  it("refuses a route without user_id, a cohort filter, no directory and an unknown team", async () => {
    expect(await reasonOf(withTeam(directory(), query("retention"), "team_00eng"))).toMatch(
      /team_unavailable: This metric does not accept/,
    )
    const cohort = { terms: [{ dimension: "cohort", op: "eq" as const, value: "c-1" }] }
    expect(
      await reasonOf(withTeam(directory(), query("sessions", [cohort]), "team_00eng")),
    ).toMatch(/cannot combine a team with a cohort/)
    expect(await reasonOf(withTeam(null, query("sessions"), "team_00eng"))).toMatch(
      /no Meibo directory/,
    )
    expect(await reasonOf(withTeam(directory(), query("sessions"), "team_00secret"))).toMatch(
      /no such team/,
    )
  })
})

describe("createLimiter", () => {
  it("runs at most the limit at once and every task in the end", async () => {
    const run = createLimiter(2)
    let active = 0
    let peak = 0
    const task = (value: number) =>
      run(async () => {
        active += 1
        peak = Math.max(peak, active)
        await new Promise((resolve) => setTimeout(resolve, 5))
        active -= 1
        return value
      })
    expect(await Promise.all([1, 2, 3, 4, 5].map(task))).toEqual([1, 2, 3, 4, 5])
    expect(peak).toBe(2)
  })

  it("frees a slot when a task fails", async () => {
    const run = createLimiter(1)
    await expect(run(() => Promise.reject(new Error("no")))).rejects.toThrow("no")
    expect(await run(async () => "next")).toBe("next")
  })
})
