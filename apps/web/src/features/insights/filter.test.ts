import { describe, expect, it } from "vitest"

import { filterAnalyses } from "./filter"

const list = [
  { name: "Daily active users", description: "People active each day", kind: "trends" as const },
  { name: "Visit to signup", description: null, kind: "funnel" as const },
  { name: "Retention", description: "New ACTIVE visitors coming back", kind: "retention" as const },
]

describe("filterAnalyses", () => {
  it("keeps everything without filters, in order", () => {
    expect(filterAnalyses(list, {})).toEqual(list)
    expect(filterAnalyses(list, { q: "   " })).toEqual(list)
  })

  it("matches name or description case-insensitively", () => {
    expect(filterAnalyses(list, { q: "active" }).map((item) => item.name)).toEqual([
      "Daily active users",
      "Retention",
    ])
    expect(filterAnalyses(list, { q: "SIGNUP" }).map((item) => item.name)).toEqual([
      "Visit to signup",
    ])
  })

  it("keeps one kind, and combines with the text", () => {
    expect(filterAnalyses(list, { kind: "funnel" })).toHaveLength(1)
    expect(
      filterAnalyses(list, { q: "active", kind: "retention" }).map((item) => item.name),
    ).toEqual(["Retention"])
    expect(filterAnalyses(list, { q: "signup", kind: "trends" })).toEqual([])
  })
})
