import {
  connectionOf,
  problemDetails,
  relayPageError,
  userCounts,
  userEventPage,
  userProfile,
  userSummaryPage,
} from "@kansoku-ui/api"
import { beforeEach, describe, expect, it } from "vitest"
import { z } from "zod"

import { createFakeHandler, type FakeHandler } from "./server"
import { POPULATION_SIZE } from "./users"

const TOKEN = "ksk_s_secret_token"
const NOW = new Date("2026-11-12T15:30:00Z")

let fake: FakeHandler

function call(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set("Authorization", `Bearer ${TOKEN}`)
  return fake.fetch(new Request(`http://fake.test${path}`, { ...init, headers }))
}

async function json(path: string) {
  const response = await call(path)
  expect(response.status).toBe(200)
  return (await response.json()) as unknown
}

async function codeOf(path: string, status = 400) {
  const response = await call(path)
  expect(response.status).toBe(status)
  return problemDetails.parse(await response.json()).code
}

const filter = (term: unknown) => `filter=${encodeURIComponent(JSON.stringify(term))}`

/** Walks every page forward, collecting user IDs. */
async function walk(query: string, size = 37): Promise<string[]> {
  const ids: string[] = []
  let after: string | null | undefined
  for (;;) {
    const cursor = after ? `&after=${after}` : ""
    const page = userSummaryPage.parse(await json(`/users?first=${size}${query}${cursor}`))
    ids.push(...page.edges.map((edge) => edge.node.userId))
    if (!page.pageInfo.hasNextPage) return ids
    after = page.pageInfo.endCursor
  }
}

beforeEach(() => {
  fake = createFakeHandler({ now: () => NOW })
})

describe("the fake users directory", () => {
  it("serves 20 users by default, most recently active first, through the production schema", async () => {
    const page = userSummaryPage.parse(await json("/users"))
    expect(page.edges).toHaveLength(20)
    const last = page.edges.map((edge) => edge.node.lastSeenAt ?? "")
    expect(last).toEqual(last.toSorted().toReversed())
    expect(page.edges[0]?.node.userId).toMatch(/^user-\d{3}$/)
  })

  it("walks the whole population once in each order, identity-only users last", async () => {
    for (const order of ["lastActivity", "firstActivity"]) {
      const ids = await walk(`&order=${order}`)
      expect(ids).toHaveLength(POPULATION_SIZE)
      expect(new Set(ids).size).toBe(POPULATION_SIZE)
      expect(ids.slice(-3)).toEqual(["user-080", "user-160", "user-240"])
    }
  })

  it("pages backward to the same rows it paged forward", async () => {
    const first = userSummaryPage.parse(await json("/users?first=10"))
    const second = userSummaryPage.parse(
      await json(`/users?first=10&after=${first.pageInfo.endCursor}`),
    )
    const back = userSummaryPage.parse(
      await json(`/users?last=10&before=${second.pageInfo.startCursor}`),
    )
    expect(back.edges.map((edge) => edge.node.userId)).toEqual(
      first.edges.map((edge) => edge.node.userId),
    )
    expect(back.pageInfo.hasPreviousPage).toBe(false)
  })

  it("rejects a cursor from the other order and a page over 100", async () => {
    const page = userSummaryPage.parse(await json("/users?first=1"))
    const response = await call(`/users?order=firstActivity&after=${page.pageInfo.endCursor}`)
    expect(response.status).toBe(400)
    expect(relayPageError.parse(await response.json()).code).toBe("invalid_cursor")
    const tooLarge = await call("/users?first=101")
    expect(relayPageError.parse(await tooLarge.json()).parameter).toBe("first")
  })

  it("searches IDs case-insensitively and literally", async () => {
    expect((await walk("&search=USER-01")).toSorted()).toEqual(
      Array.from({ length: 10 }, (_, index) => `user-01${index}`),
    )
    expect(await walk("&search=%25")).toEqual([])
  })

  it("filters by traits with AND, including numeric comparisons and unset", async () => {
    const pro = userSummaryPage.parse(
      await json(`/users?first=100&${filter({ dimension: "user:plan", op: "eq", value: "pro" })}`),
    )
    expect(pro.edges.length).toBeGreaterThan(0)
    for (const { node } of pro.edges) expect(node.traits.plan).toBe("pro")
    const big = `${filter({ dimension: "user:plan", op: "eq", value: "pro" })}&${filter({ dimension: "user:company_size", op: "gt", value: 100 })}`
    const bigPro = userSummaryPage.parse(await json(`/users?first=100&${big}`))
    expect(bigPro.edges.length).toBeGreaterThan(0)
    expect(bigPro.edges.length).toBeLessThan(pro.edges.length)
    for (const { node } of bigPro.edges) {
      expect(node.traits.plan).toBe("pro")
      expect(node.traits.company_size).toBeGreaterThan(100)
    }
    const unset = userSummaryPage.parse(
      await json(`/users?first=100&${filter({ dimension: "user:role", op: "unset" })}`),
    )
    expect(unset.edges.length).toBeGreaterThan(0)
    for (const { node } of unset.edges) expect(node.traits.role).toBeUndefined()
  })

  it("restricts to users active in a range", async () => {
    const recent = await walk("&from=2026-11-05&to=2026-11-12")
    const all = await walk("")
    expect(recent.length).toBeGreaterThan(0)
    expect(recent.length).toBeLessThan(all.length)
    expect(recent).not.toContain("user-080")
  })

  it("includes and excludes a behavioural cohort's members, which partition the population", async () => {
    const created = await call("/cohorts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "active",
        kind: "behavioural",
        conditions: [{ did: "page_view", withinDays: 30 }],
      }),
    })
    const { id } = (await created.json()) as { id: string }
    const range = "from=2026-10-13&to=2026-11-12"
    const members = connectionOf(z.string()).parse(
      await json(`/cohorts/${id}/members?${range}&first=100`),
    )
    for (const { node } of members.edges) expect(node).toMatch(/^user-\d{3}$/)
    const inside = await walk(`&${filter({ dimension: "cohort", op: "eq", value: id })}`)
    const outside = await walk(`&${filter({ dimension: "cohort", op: "neq", value: id })}`)
    expect(inside.length + outside.length).toBe(POPULATION_SIZE)
    expect(inside.some((userId) => outside.includes(userId))).toBe(false)
    const missing = filter({
      dimension: "cohort",
      op: "eq",
      value: "00000000-0000-4000-8000-0000000000ff",
    })
    expect(await codeOf(`/users?${missing}`, 404)).toBe("cohort_not_found")
  })

  it("rejects what kansoku rejects, with its codes", async () => {
    expect(await codeOf("/users?order=bogus")).toBe("invalid_users_query")
    expect(await codeOf("/users?search=")).toBe("invalid_users_query")
    expect(await codeOf("/users?from=2026-11-01")).toBe("invalid_users_query")
    expect(await codeOf("/users?from=2026-11-05&to=2026-11-01")).toBe("invalid_users_query")
    expect(await codeOf("/users?foo=1")).toBe("unsupported_query_parameter")
    expect(await codeOf("/users?search=a&search=b")).toBe("invalid_query_parameter")
    expect(await codeOf(`/users?${filter({ dimension: "source", op: "eq", value: "web" })}`)).toBe(
      "invalid_users_query",
    )
    expect(await codeOf("/users?filter=user:plan:eq:a|user:plan:eq:b")).toBe("invalid_users_query")
    const nine = Array.from({ length: 9 }, () => filter({ dimension: "user:plan", op: "set" }))
    expect(await codeOf(`/users?${nine.join("&")}`)).toBe("invalid_users_query")
  })

  it("answers the same directory for the same clock", async () => {
    const again = createFakeHandler({ now: () => NOW })
    const first = await (await call("/users?first=100")).text()
    const headers = { Authorization: `Bearer ${TOKEN}` }
    const second = await (
      await again.fetch(new Request("http://fake.test/users?first=100", { headers }))
    ).text()
    expect(second).toBe(first)
  })
})

describe("the fake user profile and history", () => {
  it("profiles every listed user and agrees with the directory row", async () => {
    const page = userSummaryPage.parse(await json("/users?first=100"))
    for (const { node } of page.edges) {
      const profile = userProfile.parse(await json(`/users/${node.userId}`))
      expect(profile.firstSeenAt).toBe(node.firstSeenAt)
      expect(profile.lastSeenAt).toBe(node.lastSeenAt)
      for (const [name, value] of Object.entries(node.traits)) {
        expect(profile.traits[name]?.value).toBe(value)
      }
      expect(Object.keys(profile.evidence).toSorted()).toEqual([
        "cookie",
        "device",
        "email_hmac",
        "email_sha256",
        "fingerprint",
      ])
    }
  })

  it("answers user_not_found for an unknown or encoded foreign ID", async () => {
    expect(await codeOf("/users/user-999", 404)).toBe("user_not_found")
    expect(await codeOf("/users/alice%2Fbob", 404)).toBe("user_not_found")
    expect(await codeOf("/users/nobody/events", 404)).toBe("user_not_found")
  })

  it("pages a history newest first across equal timestamps, matching its event count", async () => {
    const userId = "user-001"
    const profile = userProfile.parse(await json(`/users/${userId}`))
    const ids: string[] = []
    const stamps: string[] = []
    let after: string | null | undefined
    for (;;) {
      const cursor = after ? `&after=${after}` : ""
      const page = userEventPage.parse(await json(`/users/${userId}/events?first=3${cursor}`))
      ids.push(...page.edges.map((edge) => edge.node.eventId))
      stamps.push(...page.edges.map((edge) => edge.node.occurredAt))
      if (!page.pageInfo.hasNextPage) break
      after = page.pageInfo.endCursor
    }
    expect(ids).toHaveLength(profile.eventCount)
    expect(new Set(ids).size).toBe(ids.length)
    expect(stamps).toEqual(stamps.toSorted().toReversed())
  })

  it("has an identify event and a stitched pre-login page view at signup", async () => {
    const page = userEventPage.parse(await json("/users/user-001/events?last=2"))
    const [identify, landing] = page.edges.map((edge) => edge.node)
    expect(identify?.eventName).toBe("identify")
    expect(landing?.isPageView).toBe(true)
    expect(landing?.path).toMatch(/^\//)
  })

  it("selects by event name and range, and rejects other filters", async () => {
    const views = userEventPage.parse(
      await json(
        `/users/user-001/events?first=100&${filter({ dimension: "event_name", op: "in", value: ["page_view", "payment_completed"] })}`,
      ),
    )
    expect(views.edges.length).toBeGreaterThan(0)
    for (const { node } of views.edges) {
      expect(["page_view", "payment_completed"]).toContain(node.eventName)
    }
    const empty = userEventPage.parse(
      await json(
        `/users/user-001/events?${filter({ dimension: "event_name", op: "eq", value: "nope" })}`,
      ),
    )
    expect(empty.edges).toEqual([])
    const source = filter({ dimension: "source", op: "eq", value: "web" })
    expect(await codeOf(`/users/user-001/events?${source}`)).toBe("invalid_users_query")
    const two = `${filter({ dimension: "event_name", op: "eq", value: "a" })}&${filter({ dimension: "event_name", op: "eq", value: "b" })}`
    expect(await codeOf(`/users/user-001/events?${two}`)).toBe("invalid_users_query")
  })
})

describe("the fake activity counts", () => {
  it("adds up to /metrics/users for the same range", async () => {
    const range = "from=2026-10-13&to=2026-11-12"
    const counts = userCounts.parse(await json(`/users/activity-counts?${range}`))
    const total = (await json(`/metrics/users?${range}&timeGrain=none`)) as {
      points: { value: number }[]
    }
    expect(counts.identified).toBeGreaterThan(0)
    expect(counts.identified + counts.anonymous).toBe(Math.round(total.points[0]?.value ?? 0))
  })

  it("requires the range", async () => {
    expect(await codeOf("/users/activity-counts")).toBe("invalid_users_query")
    expect(await codeOf("/users/activity-counts?from=2026-10-13&to=2026-11-12&search=a")).toBe(
      "unsupported_query_parameter",
    )
  })
})

describe("the fake histories", () => {
  it("agree with the directory's activity extrema and group events into visits", async () => {
    const { historyOf, populationOf } = await import("./users")
    let multiEventSessions = 0
    for (const user of populationOf(NOW)) {
      const activity = historyOf(user).filter((row) => row.eventName !== "identify")
      if (user.firstActivity === null) {
        expect(activity).toEqual([])
        continue
      }
      expect(Math.min(...activity.map((row) => row.at))).toBe(user.firstActivity)
      expect(Math.max(...activity.map((row) => row.at))).toBe(user.lastActivity)
      const sizes = new Map<string, number>()
      for (const row of activity) sizes.set(row.sessionId, (sizes.get(row.sessionId) ?? 0) + 1)
      multiEventSessions += [...sizes.values()].filter((size) => size > 1).length
    }
    expect(multiEventSessions).toBeGreaterThan(POPULATION_SIZE)
  })
})

const userFilter = (id: string) => filter({ dimension: "user_id", op: "eq", value: id })
const points = async (path: string) =>
  (
    (await json(path)) as {
      points: { bucket: string | null; group: Record<string, string | null>; value: number }[]
    }
  ).points

describe("the fake user_id filter", () => {
  it("counts a user's history events by day, matching the history in the range", async () => {
    const range = "from=2026-05-01&to=2026-11-12"
    const series = await points(`/metrics/events?${range}&timeGrain=day&${userFilter("user-001")}`)
    const history = userEventPage.parse(await json(`/users/user-001/events?first=100&${range}`))
    const total = series.reduce((sum, point) => sum + point.value, 0)
    expect(total).toBe(history.edges.length)
    expect(total).toBeGreaterThan(0)
    const days = new Set(history.edges.map((edge) => edge.node.occurredAt.slice(0, 10)))
    expect(new Set(series.map((point) => point.bucket))).toEqual(days)
  })

  it("ranks a user's events and pages, and counts sessions and revenue from the history", async () => {
    const range = "from=2026-05-01&to=2026-11-12&timeGrain=none"
    const byName = await points(
      `/metrics/events?${range}&groupBy=event_name&${userFilter("user-001")}`,
    )
    expect(byName.map((point) => point.group.event_name)).toContain("identify")
    const pages = await points(
      `/metrics/page-views?${range}&groupBy=route&${userFilter("user-001")}`,
    )
    for (const point of pages) expect(point.group.route).toMatch(/^\//)
    const sessions = await points(
      `/metrics/sessions?${range}&groupBy=device_class&${userFilter("user-001")}`,
    )
    expect(sessions.reduce((sum, point) => sum + point.value, 0)).toBeGreaterThan(0)
    const users = await points(`/metrics/users?${range}&${userFilter("user-001")}`)
    expect(users).toEqual([{ bucket: null, group: {}, value: 1 }])
  })

  it("selects several users with in, and nobody for an unknown ID", async () => {
    const range = "from=2026-05-01&to=2026-11-12&timeGrain=none"
    const both = filter({ dimension: "user_id", op: "in", value: ["user-001", "user-002"] })
    expect(await points(`/metrics/users?${range}&${both}`)).toEqual([
      { bucket: null, group: {}, value: 2 },
    ])
    expect(await points(`/metrics/events?${range}&${userFilter("nobody")}`)).toEqual([])
  })

  it("splits a user by cohort membership", async () => {
    const created = await call("/cohorts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "c",
        kind: "behavioural",
        conditions: [{ did: "page_view", withinDays: 30 }],
      }),
    })
    const { id } = (await created.json()) as { id: string }
    const range = "from=2026-05-01&to=2026-11-12&timeGrain=none"
    const split = await points(
      `/metrics/users?${range}&groupBy=cohort:${id}&${userFilter("user-001")}`,
    )
    expect(split).toEqual([{ bucket: null, group: { [`cohort:${id}`]: "in" }, value: 1 }])
  })

  it("is refused where kansoku refuses it", async () => {
    const range = "from=2026-10-01&to=2026-11-12"
    expect(await codeOf(`/metrics/retention?${range}&${userFilter("user-001")}`)).toBe(
      "invalid_metric",
    )
    expect(await codeOf(`/metrics/funnel?${range}&steps=a,b&${userFilter("user-001")}`)).toBe(
      "invalid_metric",
    )
  })
})
