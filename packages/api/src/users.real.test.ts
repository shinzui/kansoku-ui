import { today } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import { createKansokuClient } from "./client"
import { KansokuError } from "./errors"
import { userFilterGroup } from "./query/dimensions"

/**
 * The producer/consumer check for kansoku's users resource (IR-17): every client operation against
 * a real kansoku, parsed by the production wire schemas. It needs a disposable account seeded with
 * identified users (traits, stitched pre-login events) and anonymous visitors, and is skipped
 * unless `KANSOKU_BASE_URL` and `KANSOKU_SERVICE_TOKEN` name one. See EP-29's Concrete Steps.
 */
const baseUrl = process.env.KANSOKU_BASE_URL
const token = process.env.KANSOKU_SERVICE_TOKEN
const live = baseUrl !== undefined && token !== undefined

describe.runIf(live)("users resource against a real kansoku", () => {
  const client = createKansokuClient({ baseUrl: baseUrl ?? "", token: token ?? "" })
  const to = today("UTC")
  const from = to.subtract({ days: 30 })

  it("lists, pages, searches and filters the directory", async () => {
    const page = await client.users.list({ first: 2 })
    expect(page.edges.length).toBeGreaterThan(0)
    if (page.pageInfo.hasNextPage) {
      const next = await client.users.list({ first: 2, after: page.pageInfo.endCursor ?? "" })
      const seen = new Set(page.edges.map((edge) => edge.node.userId))
      expect(next.edges.some((edge) => seen.has(edge.node.userId))).toBe(false)
    }
    const userId = page.edges[0]?.node.userId ?? ""
    const searched = await client.users.list({ search: userId, order: "first_seen" })
    expect(searched.edges.map((edge) => edge.node.userId)).toContain(userId)
    const filtered = await client.users.list({
      from: from.toString(),
      to: to.toString(),
      traits: [{ dimension: "user:plan", op: "set" }],
    })
    for (const { node } of filtered.edges) expect(node.traits.plan).toBeDefined()
  })

  it("reads a profile and its history for every listed user", async () => {
    const page = await client.users.list({ first: 20 })
    for (const { node } of page.edges) {
      const profile = await client.users.get(node.userId)
      expect(profile.userId).toBe(node.userId)
      const history = await client.users.events(node.userId, { first: 5 })
      expect(history.edges.length).toBeLessThanOrEqual(5)
      if (history.edges.length > 0) {
        const name = history.edges[0]?.node.eventName ?? ""
        const named = await client.users.events(node.userId, { eventNames: [name] })
        for (const edge of named.edges) expect(edge.node.eventName).toBe(name)
      }
    }
  })

  it("answers an unknown user with user_not_found", async () => {
    const error = await client.users.get("no-such-user-ep29").catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(KansokuError)
    expect((error as KansokuError).code).toBe("user_not_found")
  })

  it("counts identified and anonymous subjects consistently with /metrics/users", async () => {
    const counts = await client.users.counts({ from, to })
    const total = await client.metrics.users({ from, to, timeGrain: "none", filters: [] })
    const value = total.points[0]?.value ?? 0
    expect(counts.identified + counts.anonymous).toBe(value)
  })

  it("selects one user on metric routes, agreeing with the user's history (IR-18)", async () => {
    const page = await client.users.list({ from: from.toString(), to: to.toString(), first: 1 })
    const userId = page.edges[0]?.node.userId ?? ""
    const filters = [userFilterGroup(userId)]
    const byName = await client.metrics.events({
      from,
      to,
      timeGrain: "none",
      groupBy: ["event_name"],
      filters,
    })
    const total = byName.points.reduce((sum, point) => sum + point.value, 0)
    let history = 0
    let after: string | undefined
    for (;;) {
      const events = await client.users.events(userId, {
        from: from.toString(),
        to: to.toString(),
        first: 100,
        ...(after ? { after } : {}),
      })
      history += events.edges.length
      if (!events.pageInfo.hasNextPage || !events.pageInfo.endCursor) break
      after = events.pageInfo.endCursor
    }
    expect(total).toBe(history)
    const active = await client.metrics.users({ from, to, timeGrain: "none", filters })
    expect(active.points[0]?.value).toBe(1)
    const refused = await client.metrics
      .retention({ from, to, filters })
      .catch((caught: unknown) => caught)
    expect((refused as KansokuError).code).toBe("invalid_metric")
    const nobody = await client.metrics.events({
      from,
      to,
      timeGrain: "none",
      filters: [userFilterGroup("no-such-user-ep32")],
    })
    expect(nobody.points).toEqual([])
  })
})
