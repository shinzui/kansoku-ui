import { parseDate } from "@internationalized/date"
import { toWireParams } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import { diagnosticEventsQuery, engagementNoticeOf } from "./engagement-notice"

describe("the engagement notice", () => {
  it("names the periods that hold diagnostic events, and says nothing when unknown", () => {
    expect(engagementNoticeOf(0, 0)).toBe("none")
    expect(engagementNoticeOf(null, undefined)).toBe("none")
    expect(engagementNoticeOf(12, 0)).toBe("current")
    expect(engagementNoticeOf(0, 3)).toBe("previous")
    expect(engagementNoticeOf(12, 3)).toBe("both")
  })

  it("asks one unfiltered whole-range count of both diagnostic events", () => {
    const params = toWireParams(
      diagnosticEventsQuery({ from: parseDate("2026-10-01"), to: parseDate("2026-10-31") }),
    )
    expect(params.get("events")).toBe("client_error,web_vital")
    expect(params.get("aggregation")).toBe("count")
    expect(params.get("timeGrain")).toBe("none")
    expect(params.getAll("filter")).toEqual([])
  })
})
