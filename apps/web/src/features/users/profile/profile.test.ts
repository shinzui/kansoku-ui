import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import { hueOf, monogramOf } from "../avatar"
import { describeEvidence, describeProperties, describeStitching } from "./describe"
import { historyRange, parseEventNames, profileSearchSchema } from "./search"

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
