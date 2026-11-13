import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import { canonicalDocument, decodeAnalysis, encodeAnalysis } from "./document"
import { starterAnalyses } from "./starters"

const today = parseDate("2026-11-12")

describe("starterAnalyses", () => {
  it("is five analyses without goals, over the last 30 days", () => {
    const starters = starterAnalyses([], today)
    expect(starters.map((starter) => starter.name)).toEqual([
      "Daily active users",
      "Weekly active users",
      "Monthly active users",
      "Page views",
      "New visitor retention",
    ])
    expect(starters.map((starter) => starter.kind)).toEqual([
      "trends",
      "trends",
      "trends",
      "trends",
      "retention",
    ])
  })

  it("adds a funnel per conversion goal, at most two", () => {
    const goals = [
      { event: "signup", role: "conversion" as const },
      { event: "newsletter", role: "important" as const },
      { event: "purchase", role: "conversion" as const },
      { event: "upgrade", role: "conversion" as const },
    ]
    const funnels = starterAnalyses(goals, today).filter((starter) => starter.kind === "funnel")
    expect(funnels.map((funnel) => funnel.name)).toEqual(["Visit to signup", "Visit to purchase"])
  })

  it("round-trips every starter through the codec unchanged", () => {
    for (const starter of starterAnalyses([{ event: "signup", role: "conversion" }], today)) {
      const decoded = decodeAnalysis(starter, today)
      if (!decoded.ok) throw new Error(`${starter.name}: ${decoded.reason}`)
      expect(decoded.title).toBe(starter.name)
      const again = encodeAnalysis({
        tabKind: decoded.tabKind,
        state: decoded.state,
        range: { preset: "last-30-days" },
      })
      expect(again.ok && canonicalDocument(again.document)).toBe(
        canonicalDocument(starter.document),
      )
    }
  })
})
