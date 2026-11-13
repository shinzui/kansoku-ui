import { parseDate } from "@internationalized/date"
import { KansokuError } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { hueOf, monogramOf } from "../avatar"
import {
  describeEvidence,
  describeHistorySummary,
  describeProperties,
  describeStitching,
  historyTotal,
  siteListUnavailableReason,
  siteListUnsupported,
} from "./describe"
import { firstDayRange, insightPeriod } from "./insights-period"
import {
  formatSites,
  historyRange,
  parseEventNames,
  parseSites,
  profileSearchSchema,
} from "./search"

describe("profile search", () => {
  it("drops malformed fields and keeps valid, distinct event names", () => {
    const search = profileSearchSchema.parse({ period: "1y", first: 500, events: "a,b" })
    expect(search).toEqual({ events: "a,b" })
    expect(parseEventNames("page_view,Bad Name,page_view,feature_used")).toEqual([
      "page_view",
      "feature_used",
    ])
    const many = Array.from({ length: 25 }, (_, index) => `e${index}`).join(",")
    expect(parseEventNames(many)).toHaveLength(20)
  })

  it("keeps canonical, distinct sites in order and drops the rest", () => {
    expect(profileSearchSchema.parse({ sites: "app.example.com" })).toEqual({
      sites: "app.example.com",
    })
    expect(
      parseSites(
        "App.Example.com,app.example.com,app.example.com.,https://x.example,app.example.com,docs.example.com",
      ),
    ).toEqual(["app.example.com", "docs.example.com"])
    expect(parseSites(undefined)).toEqual([])
    const many = Array.from({ length: 25 }, (_, index) => `s${index}.example`).join(",")
    expect(parseSites(many)).toHaveLength(20)
    expect(formatSites([])).toBeUndefined()
    expect(formatSites(["a.example", "b.example"])).toBe("a.example,b.example")
  })

  it("includes today in a history period, since a history is not an aggregate", () => {
    const today = parseDate("2026-11-12")
    expect(historyRange("7d", today)).toEqual({ from: "2026-11-06", to: "2026-11-13" })
    expect(historyRange("all", today)).toBeUndefined()
    expect(historyRange(undefined, today)).toBeUndefined()
  })
})

describe("profile wording", () => {
  it("describes evidence in words, without zero kinds", () => {
    expect(
      describeEvidence({ cookie: 2, device: 1, email_hmac: 1, fingerprint: 0, email_sha256: 0 }),
    ).toBe("Linked by 2 browser cookies, 1 device ID and 1 email hash.")
    expect(describeEvidence({ cookie: 1 })).toBe("Linked by 1 browser cookie.")
    expect(describeEvidence({ cookie: 0 })).toBe(
      "No linked identifiers are retained for this user.",
    )
  })

  it("describes stitching and properties", () => {
    expect(describeStitching(0)).toBe("No anonymous visitors are stitched to this user.")
    expect(describeStitching(1)).toMatch(/^1 anonymous visitor stitched/)
    expect(describeProperties({ amount: 49, plan: "pro" })).toBe("amount: 49, plan: pro")
  })

  it("draws a stable monogram and hue from the ID", () => {
    expect(monogramOf("user-042")).toBe("42")
    expect(monogramOf("alice@example.com")).toBe("AL")
    expect(monogramOf("@@")).toBe("?")
    expect(hueOf("user-042")).toBe(hueOf("user-042"))
    expect(hueOf("user-042")).not.toBe(hueOf("user-043"))
  })
})

describe("the Activity section's period", () => {
  const today = parseDate("2026-11-12")

  it("keeps the preset for a long-standing user and clamps a newer one to their first day", () => {
    const old = insightPeriod("last-90-days", today, "2026-01-05T10:00:00.000Z")
    expect(old).toEqual({
      kind: "period",
      range: { from: parseDate("2026-08-14"), to: today },
      clamped: false,
    })
    const recent = insightPeriod("last-90-days", today, "2026-11-02T09:00:00.000Z")
    expect(recent).toEqual({
      kind: "period",
      range: { from: parseDate("2026-11-02"), to: today },
      clamped: true,
    })
  })

  it("waits for a user first active today, and keeps the preset for one never active", () => {
    expect(insightPeriod("last-30-days", today, "2026-11-12T01:00:00.000Z")).toEqual({
      kind: "too-new",
    })
    expect(insightPeriod("last-30-days", today, null)).toMatchObject({
      kind: "period",
      clamped: false,
    })
  })

  it("reads arrival on the first day only once it is complete", () => {
    expect(firstDayRange("2026-11-02T09:00:00.000Z", today)).toEqual({
      from: parseDate("2026-11-02"),
      to: parseDate("2026-11-03"),
    })
    expect(firstDayRange("2026-11-12T09:00:00.000Z", today)).toBeNull()
    expect(firstDayRange(null, today)).toBeNull()
  })
})

const problem = (status: number, code: string) =>
  new KansokuError({ status, code, title: "", detail: "kansoku says no", retryable: false })

describe("history summary", () => {
  const hosts = [
    { host: "www.example.com", eventCount: 1200, lastSeenAt: "2026-11-01T00:00:00.000Z" },
    { host: "app.example.com", eventCount: 30, lastSeenAt: "2026-11-02T00:00:00.000Z" },
    { host: null, eventCount: 5, lastSeenAt: "2026-11-03T00:00:00.000Z" },
  ]
  const base = { shown: 50, retained: 9999, events: 0, sites: 0, period: undefined }

  it("totals the selected sites, or every entry including events without a site", () => {
    expect(historyTotal(hosts, [])).toBe(1235)
    expect(historyTotal(hosts, ["app.example.com"])).toBe(30)
    expect(historyTotal(hosts, ["app.example.com", "gone.example.com"])).toBe(30)
    expect(historyTotal([], [])).toBe(0)
  })

  it("states an exact total with every active filter", () => {
    expect(describeHistorySummary({ ...base, total: 1235 })).toBe(
      "Showing 50 of 1,235 retained events",
    )
    expect(describeHistorySummary({ ...base, shown: 30, total: 30, sites: 1 })).toBe(
      "Showing 30 of 30 retained events, filtered by 1 site",
    )
    expect(
      describeHistorySummary({ ...base, total: 312, events: 2, sites: 3, period: "Last 7 days" }),
    ).toBe("Showing 50 of 312 retained events, filtered by 2 events and 3 sites, last 7 days")
    expect(describeHistorySummary({ ...base, total: 312, period: "Last 30 days" })).toBe(
      "Showing 50 of 312 retained events, last 30 days",
    )
  })

  it("falls back to today's wording without the site list", () => {
    expect(describeHistorySummary({ ...base, total: null })).toBe(
      "Showing 50 of 9,999 retained events",
    )
    expect(
      describeHistorySummary({ ...base, shown: 1, total: null, events: 1, period: "Last 7 days" }),
    ).toBe("1 event on this page, filtered by 1 event, last 7 days")
  })

  it("explains why the site control is unavailable", () => {
    expect(siteListUnavailableReason(problem(404, "not_found"))).toBe(
      "Filtering by site needs a newer kansoku",
    )
    expect(siteListUnsupported(problem(404, "not_found"))).toBe(true)
    expect(siteListUnsupported(problem(404, "user_not_found"))).toBe(false)
    expect(siteListUnsupported(null)).toBe(false)
    expect(siteListUnavailableReason(problem(400, "user_hosts_too_large"))).toBe(
      "This user has events on more than 1,000 sites",
    )
    expect(siteListUnavailableReason(new Error("network down"))).toBe("network down")
  })
})
