import { parseDate } from "@internationalized/date"
import { describe, expect, it } from "vitest"

import type { Tab } from "@/shell/tabs/registry"

import { canonicalDocument, encodeAnalysis } from "./document"
import { saveStateOf } from "./save-state"

const savedOn = parseDate("2026-11-12")
const funnel = {
  route: "funnel",
  from: "2026-10-13",
  to: "2026-11-12",
  filters: [],
  steps: ["page_view", "signup"],
}

function linkedTab(
  state: Record<string, unknown>,
  range: Parameters<typeof encodeAnalysis>[0]["range"],
): Tab {
  const encoded = encodeAnalysis({ tabKind: "funnel", state, range })
  if (!encoded.ok) throw new Error(encoded.reason)
  return {
    id: "t1",
    kind: "funnel",
    title: "Visit to signup",
    state,
    createdAt: "2026-11-12T00:00:00Z",
    link: {
      type: "saved-analysis",
      connectionId: "default",
      analysisId: "a1",
      revision: "1",
      name: "Visit to signup",
      baseline: canonicalDocument(encoded.document),
    },
  }
}

describe("saveStateOf", () => {
  it("knows unsaveable kinds and unlinked tabs", () => {
    const tab = { id: "t", kind: "paths", title: "Paths", state: {}, createdAt: "" }
    expect(saveStateOf(tab, "default", savedOn)).toBe("unsaveable")
    expect(saveStateOf({ ...tab, kind: "funnel", state: funnel }, "default", savedOn)).toBe(
      "unsaved",
    )
  })

  it("is saved right after saving, and the next day with a relative range", () => {
    const tab = linkedTab(funnel, { preset: "last-30-days" })
    expect(saveStateOf(tab, "default", savedOn)).toBe("saved")
    // Reopened the next day: the tab's dates are the preset's dates for that day.
    const nextDay = { ...tab, state: { ...funnel, from: "2026-10-14", to: "2026-11-13" } }
    expect(saveStateOf(nextDay, "default", parseDate("2026-11-13"))).toBe("saved")
  })

  it("is changed by a step, or by dates moved off the preset", () => {
    const tab = linkedTab(funnel, { preset: "last-30-days" })
    const stepped = { ...tab, state: { ...funnel, steps: ["page_view", "signup", "purchase"] } }
    expect(saveStateOf(stepped, "default", savedOn)).toBe("changed")
    const moved = { ...tab, state: { ...funnel, from: "2026-10-01" } }
    expect(saveStateOf(moved, "default", savedOn)).toBe("changed")
  })

  it("keeps fixed dates fixed", () => {
    const tab = linkedTab(funnel, { from: funnel.from, to: funnel.to })
    expect(saveStateOf(tab, "default", parseDate("2026-12-01"))).toBe("saved")
  })

  it("does not count a link from another connection", () => {
    const tab = linkedTab(funnel, { preset: "last-30-days" })
    expect(saveStateOf(tab, "other", savedOn)).toBe("other-connection")
  })
})
