// @vitest-environment node
import type { KansokuClient, UserDirectoryInput, UserSummary } from "@kansoku-ui/api"
import {
  createMeiboDirectory,
  loadMeiboConfig,
  type MeiboConfig,
  type MeiboDirectory,
} from "@kansoku-ui/api/server"
import { createFakeMeibo, MEIBO_AVATAR_ETAG, MEIBO_SUBJECTS } from "@kansoku-ui/testing"
import { beforeEach, describe, expect, it } from "vitest"

import { meiboDirectory, resetMeiboDirectoryForTests } from "./meibo.server"
import { configurationProblem, resetConfigurationCheckForTests } from "./startup"
import { listTeamUsers } from "./team-users"

let failing = false
let fake = createFakeMeibo({ failing: () => failing })
let clock = 1_000
const config = (): MeiboConfig => ({
  baseUrl: "http://meibo.test",
  tokenUrl: "http://meibo.test/oauth/token",
  clientId: fake.clientId,
  clientSecret: fake.clientSecret,
  organization: "tan",
})
const directory = (): MeiboDirectory =>
  createMeiboDirectory({ config: config(), fetch: fake.fetch, now: () => clock })
const reads = (fragment: string) => fake.requests.filter((line) => line.includes(fragment)).length

beforeEach(() => {
  failing = false
  clock = 1_000
  fake = createFakeMeibo({ failing: () => failing })
})

describe("loadMeiboConfig", () => {
  it("is off when nothing is set", () => {
    expect(loadMeiboConfig({})).toBeNull()
  })

  it("refuses a partial configuration, naming settings but never values", () => {
    const attempt = () =>
      loadMeiboConfig({
        KANSOKU_UI_MEIBO_URL: "http://meibo.test",
        KANSOKU_UI_MEIBO_CLIENT_SECRET: "do-not-echo",
      })
    expect(attempt).toThrow(/KANSOKU_UI_MEIBO_TOKEN_URL/)
    expect(attempt).not.toThrow(/do-not-echo/)
  })

  it("reads a complete configuration", () => {
    expect(
      loadMeiboConfig({
        KANSOKU_UI_MEIBO_URL: "http://meibo.test/",
        KANSOKU_UI_MEIBO_TOKEN_URL: "http://auth.test/oauth/token",
        KANSOKU_UI_MEIBO_CLIENT_ID: "id",
        KANSOKU_UI_MEIBO_CLIENT_SECRET: "secret",
        KANSOKU_UI_MEIBO_ORGANIZATION: "tan",
      }),
    ).toMatchObject({ baseUrl: "http://meibo.test", organization: "tan" })
  })
})

describe("the off switch", () => {
  it("has no directory, and so makes no Meibo request, when no setting is present", () => {
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("KANSOKU_UI_MEIBO_")) delete process.env[name]
    }
    resetMeiboDirectoryForTests()
    expect(meiboDirectory()).toBeNull()
  })

  it("makes a partial configuration a startup problem", () => {
    resetConfigurationCheckForTests()
    const problem = configurationProblem({
      KANSOKU_BASE_URL: "http://kansoku.test",
      KANSOKU_SERVICE_TOKEN: "ksk_s_test",
      KANSOKU_UI_MEIBO_URL: "http://meibo.test",
    })
    resetConfigurationCheckForTests()
    expect(problem).toMatch(/KANSOKU_UI_MEIBO_CLIENT_ID/)
  })
})

describe("people", () => {
  it("names an organization member with their organization teams and avatar", async () => {
    const answer = await directory().people([MEIBO_SUBJECTS.ada])
    expect(answer).toEqual({
      state: "ok",
      people: {
        [MEIBO_SUBJECTS.ada]: {
          principalId: "person_00ada",
          kind: "person",
          handle: "ada",
          displayName: "Ada Lovelace",
          lifecycle: "active",
          avatar: "present",
          description: "Writes the analytical engine's programs",
          // Secret team belongs to another organization, so it is not named.
          teams: [{ id: "team_00eng", handle: "engineering", displayName: "Engineering" }],
        },
      },
    })
  })

  it("never sends an ID that is not a Shōmei subject", async () => {
    const answer = await directory().people(["user-001", "alice", "user_SHORT", MEIBO_SUBJECTS.ada])
    expect(answer.state === "ok" && Object.keys(answer.people)).toEqual([MEIBO_SUBJECTS.ada])
    expect(fake.requests.filter((line) => line.includes("by-credential"))).toEqual([
      `GET /v1/principals/by-credential/${MEIBO_SUBJECTS.ada}`,
    ])
    for (const id of ["user-001", "alice", "user_SHORT"]) {
      expect(fake.requests.some((line) => line.includes(id))).toBe(false)
    }
  })

  it("makes no request at all when no ID is a Shōmei subject", async () => {
    expect(await directory().people(["user-001", "user-002"])).toEqual({ state: "ok", people: {} })
    expect(fake.requests).toEqual([])
  })

  it("leaves outsiders, paused and unlinked people unknown", async () => {
    const answer = await directory().people([
      MEIBO_SUBJECTS.outsider,
      MEIBO_SUBJECTS.paused,
      MEIBO_SUBJECTS.unlinked,
    ])
    expect(answer).toEqual({
      state: "ok",
      people: {
        [MEIBO_SUBJECTS.outsider]: "unknown",
        [MEIBO_SUBJECTS.paused]: "unknown",
        [MEIBO_SUBJECTS.unlinked]: "unknown",
      },
    })
    // The scope snapshot, not memberships, decides who is in: outsiders cost no memberships read.
    expect(reads("/memberships")).toBe(0)
  })

  it("asks Meibo once per distinct subject while the answer is fresh", async () => {
    const people = directory()
    const subjects = [MEIBO_SUBJECTS.ada, MEIBO_SUBJECTS.grace, MEIBO_SUBJECTS.unlinked]
    for (let round = 0; round < 10; round++) {
      // oxlint-disable-next-line eslint/no-await-in-loop -- later rounds must come from the cache
      expect((await people.people(subjects)).state).toBe("ok")
    }
    expect(reads("by-credential")).toBe(3)
    expect(reads("/oauth/token")).toBe(1)
    clock += 60_001
    await people.people(subjects)
    expect(reads("by-credential")).toBe(6)
  })

  it("is unavailable when Meibo fails, and does not cache the failure", async () => {
    const people = directory()
    failing = true
    expect(await people.people([MEIBO_SUBJECTS.ada])).toEqual({ state: "unavailable" })
    failing = false
    expect((await people.people([MEIBO_SUBJECTS.ada])).state).toBe("ok")
  })

  it("is unavailable when the token endpoint refuses the client", async () => {
    const refused = createMeiboDirectory({
      config: { ...config(), clientSecret: "wrong" },
      fetch: fake.fetch,
    })
    expect(await refused.people([MEIBO_SUBJECTS.ada])).toEqual({ state: "unavailable" })
  })
})

describe("teams", () => {
  it("lists only the organization's active teams, by name", async () => {
    expect(await directory().teams()).toEqual({
      state: "ok",
      teams: [
        { id: "team_00eng", handle: "engineering", displayName: "Engineering" },
        { id: "team_00platform", handle: "platform", displayName: "Platform" },
      ],
    })
  })

  it("expands a team to its organization members' subjects, nested teams included", async () => {
    const answer = await directory().teamSubjects("team_00eng")
    // Grace comes from the nested Platform team; the agent, the outsider, the paused and the
    // unlinked person are left out.
    expect(answer).toEqual({
      state: "ok",
      team: { id: "team_00eng", handle: "engineering", displayName: "Engineering" },
      subjects: [MEIBO_SUBJECTS.ada, MEIBO_SUBJECTS.grace].toSorted(),
      truncated: false,
    })
  })

  it("does not find a team outside the organization", async () => {
    expect(await directory().teamSubjects("team_00secret")).toEqual({ state: "not_found" })
    expect(await directory().teamSubjects("not a team")).toEqual({ state: "not_found" })
  })
})

describe("avatar", () => {
  it("serves a member's avatar with its ETag and revalidates it", async () => {
    const served = await directory().avatar("person_00ada", null)
    expect(served.status).toBe(200)
    expect(served.headers.get("content-type")).toBe("image/png")
    expect(served.headers.get("etag")).toBe(MEIBO_AVATAR_ETAG)
    expect((await directory().avatar("person_00ada", MEIBO_AVATAR_ETAG)).status).toBe(304)
  })

  it("answers 404 for a member without one and anyone outside the organization", async () => {
    expect((await directory().avatar("person_00grace", null)).status).toBe(404)
    expect((await directory().avatar("person_00outsider", null)).status).toBe(404)
    expect((await directory().avatar("../../oauth/token", null)).status).toBe(404)
  })
})

describe("listTeamUsers", () => {
  const summary = (userId: string, lastSeenAt: string | null): UserSummary => ({
    userId,
    traits: {},
    firstSeenAt: lastSeenAt,
    lastSeenAt,
  })

  function clientWith(users: UserSummary[]) {
    const calls: (UserDirectoryInput & { first?: number })[] = []
    const client = {
      users: {
        list: async (input: UserDirectoryInput & { first?: number }) => {
          calls.push(input)
          const needle = input.search?.toLowerCase() ?? ""
          const rows = users.filter((user) => user.userId.toLowerCase().includes(needle))
          return {
            edges: rows.map((node) => ({ node, cursor: node.userId })),
            pageInfo: { hasNextPage: false, hasPreviousPage: false },
          }
        },
      },
    } as unknown as KansokuClient
    return { client, calls }
  }

  it("asks kansoku once per member subject with the other filters, and orders the union", async () => {
    const { client, calls } = clientWith([
      summary(MEIBO_SUBJECTS.ada, "2026-12-01T00:00:00Z"),
      summary(`${MEIBO_SUBJECTS.ada}x`, "2026-12-09T00:00:00Z"),
      summary(MEIBO_SUBJECTS.grace, "2026-12-05T00:00:00Z"),
      summary("user-001", "2026-12-10T00:00:00Z"),
    ])
    const input = { from: "2026-11-01", to: "2026-12-01", order: "last_seen" as const }
    const page = await listTeamUsers(client, directory(), { ...input, first: 50 }, "team_00eng")
    expect(page.edges.map((edge) => edge.node.userId)).toEqual([
      MEIBO_SUBJECTS.grace,
      MEIBO_SUBJECTS.ada,
    ])
    expect(page.pageInfo.hasNextPage).toBe(false)
    expect(page.team).toMatchObject({ displayName: "Engineering", truncated: false })
    expect(calls).toHaveLength(2)
    for (const call of calls) {
      expect(call).toMatchObject({ from: "2026-11-01", to: "2026-12-01", order: "last_seen" })
      expect([MEIBO_SUBJECTS.ada, MEIBO_SUBJECTS.grace]).toContain(call.search)
    }
  })

  it("applies the page's own ID search to the subjects", async () => {
    const { client, calls } = clientWith([summary(MEIBO_SUBJECTS.ada, null)])
    const page = await listTeamUsers(client, directory(), { search: "AAAA" }, "team_00eng")
    expect(page.edges.map((edge) => edge.node.userId)).toEqual([MEIBO_SUBJECTS.ada])
    expect(calls.map((call) => call.search)).toEqual([MEIBO_SUBJECTS.ada])
  })

  it("refuses a team filter without a directory, and fails clearly when it is down", async () => {
    const { client } = clientWith([])
    await expect(listTeamUsers(client, null, {}, "team_00eng")).rejects.toMatchObject({
      code: "directory_off",
    })
    failing = true
    await expect(listTeamUsers(client, directory(), {}, "team_00eng")).rejects.toMatchObject({
      code: "directory_unavailable",
      status: 503,
    })
    failing = false
    await expect(listTeamUsers(client, directory(), {}, "team_00secret")).rejects.toMatchObject({
      code: "team_not_found",
    })
  })
})
