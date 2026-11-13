import { describe, expect, it } from "vitest"

import userCountsFixture from "./__fixtures__/user-counts.json"
import userEventsFixture from "./__fixtures__/user-events-page.json"
import userProfileFixture from "./__fixtures__/user-profile.json"
import usersPageFixture from "./__fixtures__/users-page.json"
import { isCanonicalHost, userCounts, userEventPage, userProfile, userSummaryPage } from "./users"

// The fixtures were recorded from a real kansoku at be4d38b (IR-17's delivering commit).
describe("users wire schemas", () => {
  it("parses a recorded directory page into UI names, keeping null activity", () => {
    const page = userSummaryPage.parse(usersPageFixture)
    expect(page.edges.map((edge) => edge.node.userId)).toEqual([
      "user-003/eu",
      "user-002",
      "user-001",
      "user-004",
    ])
    const first = page.edges[2]?.node
    expect(first?.firstSeenAt).toBe("2026-11-02T09:00:00.000Z")
    expect(first?.traits.company_size).toBe(48)
    expect(first?.traits.plan).toBe("pro")
    const identityOnly = page.edges[3]?.node
    expect(identityOnly?.lastSeenAt).toBeNull()
  })

  it("parses a recorded profile with trait origins, evidence counts and an organisation", () => {
    const profile = userProfile.parse(userProfileFixture)
    expect(profile.traits.plan).toEqual({
      value: "pro",
      observedAt: "2026-11-02T09:02:00.000Z",
      origin: "set",
    })
    expect(profile.evidence).toEqual({
      cookie: 1,
      device: 1,
      email_hmac: 1,
      email_sha256: 0,
      fingerprint: 0,
    })
    expect(profile.eventCount).toBe(8)
    expect(profile.stitchedAnonymousSubjects).toBe(1)
    expect(profile.organization?.organizationId).toBe("org_acme")
  })

  it("accepts set_once, a null organisation and null activity, and rejects other origins", () => {
    const bare = {
      ...userProfileFixture,
      firstActivityAt: null,
      lastActivityAt: null,
      organization: null,
      traits: {
        plan: { value: "free", observedAt: "2026-11-01T08:00:00.000Z", operation: "set_once" },
      },
    }
    const parsed = userProfile.parse(bare)
    expect(parsed.traits.plan?.origin).toBe("set_once")
    expect(parsed.organization).toBeNull()
    const unknown = { ...bare, traits: { plan: { ...bare.traits.plan, operation: "merge" } } }
    expect(userProfile.safeParse(unknown).success).toBe(false)
  })

  it("parses a recorded history page newest first with declared properties", () => {
    const page = userEventPage.parse(userEventsFixture)
    const [payment, view] = page.edges.map((edge) => edge.node)
    expect(payment?.properties).toEqual({ amount: 49, plan: "pro" })
    expect(view?.isPageView).toBe(true)
    expect(view?.path).toBe("/docs")
    expect(page.pageInfo.hasNextPage).toBe(true)
  })

  it("parses recorded counts and rejects a negative count", () => {
    expect(userCounts.parse(userCountsFixture)).toEqual({ identified: 3, anonymous: 3 })
    expect(userCounts.safeParse({ identified: -1, anonymous: 0 }).success).toBe(false)
  })
})

describe("isCanonicalHost", () => {
  it("accepts kansoku's canonical hosts and rejects anything it would refuse", () => {
    for (const host of ["app.example.com", "localhost", "xn--bcher-kva.example", "a"]) {
      expect(isCanonicalHost(host)).toBe(true)
    }
    for (const host of [
      "",
      "App.Example.com",
      "app.example.com.",
      "app.example.com:443",
      "https://app.example.com",
      "app.example.com/path",
      "user@app.example.com",
      "app example.com",
      "app.example.com?q",
      "app.example.com#x",
      "a".repeat(254),
    ]) {
      expect(isCanonicalHost(host)).toBe(false)
    }
    expect(isCanonicalHost("a".repeat(253))).toBe(true)
  })
})
