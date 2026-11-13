import { parseDate } from "@internationalized/date"
import type { JsonObject } from "@kansoku-ui/api"
import { describe, expect, it } from "vitest"

import {
  analysisKindOfTab,
  canonicalDocument,
  decodeAnalysis,
  DOCUMENT_VERSION,
  encodeAnalysis,
  type EncodeResult,
  suggestRange,
} from "./document"

const today = parseDate("2026-11-12")
const last30 = { from: "2026-10-13", to: "2026-11-12" }

const metric = {
  route: "events",
  ...last30,
  timeGrain: "day",
  filters: [{ terms: [{ dimension: "event_name", op: "eq", value: "signup" }] }],
  groupBy: ["prop:plan"],
  kind: "bar",
  ma: 7,
  lines: [{ value: 100, label: "goal" }],
  compose: { by: "cohorts", ids: ["11111111-1111-4111-8111-111111111111"], everyone: true },
}
const funnel = { route: "funnel", ...last30, filters: [], steps: ["page_view", "signup"] }
const retention = {
  route: "retention",
  from: "2026-10-13",
  to: "2026-11-12",
  timeGrain: "day",
  filters: [],
  days: [1, 7, 14, 30],
  curves: "segments",
}

function envelope(result: EncodeResult) {
  if (!result.ok) throw new Error(result.reason)
  return result
}

function saved(result: EncodeResult, name = "Saved") {
  const { kind, documentVersion, document } = envelope(result)
  return { name, kind, documentVersion, document: document as JsonObject }
}

describe("analysisKindOfTab", () => {
  it("saves metric, funnel and retention tabs only", () => {
    expect(analysisKindOfTab("metric")).toBe("trends")
    expect(analysisKindOfTab("funnel")).toBe("funnel")
    expect(analysisKindOfTab("retention")).toBe("retention")
    expect(analysisKindOfTab("paths")).toBeNull()
    expect(analysisKindOfTab("experiment")).toBeNull()
    expect(analysisKindOfTab("toString")).toBeNull()
  })
})

describe("encodeAnalysis and decodeAnalysis", () => {
  it.each([
    ["metric", metric, "trends"],
    ["funnel", funnel, "funnel"],
    ["retention", retention, "retention"],
  ] as const)("round-trips a %s tab with a relative range", (tabKind, state, kind) => {
    const encoded = envelope(encodeAnalysis({ tabKind, state, range: { preset: "last-30-days" } }))
    expect(encoded.kind).toBe(kind)
    expect(encoded.documentVersion).toBe(DOCUMENT_VERSION)
    expect(encoded.document.range).toEqual({ preset: "last-30-days" })
    expect(encoded.document.state).not.toHaveProperty("from")
    expect(encoded.document.state).not.toHaveProperty("to")
    const decoded = decodeAnalysis(saved(encoded, "Mine"), today)
    expect(decoded).toEqual({ ok: true, tabKind, state, title: "Mine" })
  })

  it("resolves a relative range against the day it is opened", () => {
    const encoded = saved(
      encodeAnalysis({ tabKind: "funnel", state: funnel, range: { preset: "last-7-days" } }),
    )
    const later = decodeAnalysis(encoded, parseDate("2026-12-01"))
    expect(later.ok && later.state).toMatchObject({ from: "2026-11-24", to: "2026-12-01" })
  })

  it("ends a closed-day route's month-to-date range at today", () => {
    const users = {
      route: "users",
      from: "2026-11-01",
      to: "2026-11-12",
      timeGrain: "day",
      filters: [],
    }
    const encoded = saved(
      encodeAnalysis({ tabKind: "metric", state: users, range: { preset: "this-month" } }),
    )
    const open = decodeAnalysis(encoded, today)
    expect(open.ok && open.state).toMatchObject({ from: "2026-11-01", to: "2026-11-12" })
    const events = saved(
      encodeAnalysis({
        tabKind: "metric",
        state: { ...users, route: "events" },
        range: { preset: "this-month" },
      }),
    )
    const openEvents = decodeAnalysis(events, today)
    expect(openEvents.ok && openEvents.state).toMatchObject({ to: "2026-11-13" })
  })

  it("keeps fixed dates", () => {
    const range = { from: "2026-01-01", to: "2026-02-01" }
    const encoded = saved(encodeAnalysis({ tabKind: "retention", state: retention, range }))
    expect(encoded.document.range).toEqual(range)
    const decoded = decodeAnalysis(encoded, today)
    expect(decoded.ok && decoded.state).toMatchObject(range)
  })

  it("drops what the tab kind does not know", () => {
    const encoded = envelope(
      encodeAnalysis({
        tabKind: "funnel",
        state: { ...funnel, stray: 1 },
        range: { preset: "last-30-days" },
      }),
    )
    expect(encoded.document.state).not.toHaveProperty("stray")
  })

  it("refuses a state its kind rejects, an unsaveable tab, and a document over the limit", () => {
    const relative = { preset: "last-30-days" } as const
    expect(
      encodeAnalysis({ tabKind: "funnel", state: { ...funnel, steps: [] }, range: relative }).ok,
    ).toBe(false)
    expect(encodeAnalysis({ tabKind: "paths", state: funnel, range: relative })).toEqual({
      ok: false,
      reason: "a paths tab cannot be saved",
    })
    const huge = {
      ...funnel,
      steps: Array.from({ length: 2000 }, (_, index) => `event_${index}_${"x".repeat(10)}`),
    }
    const result = encodeAnalysis({ tabKind: "funnel", state: huge, range: relative })
    expect(result.ok).toBe(false)
    expect(!result.ok && result.reason).toContain("at most 32 KiB")
    expect(
      encodeAnalysis({ tabKind: "funnel", state: funnel, range: { preset: "next-week" as never } })
        .ok,
    ).toBe(false)
  })

  it("never throws on a document it cannot read", () => {
    const good = saved(
      encodeAnalysis({ tabKind: "funnel", state: funnel, range: { preset: "last-30-days" } }),
    )
    const reasons = [
      { ...good, documentVersion: 99 },
      { ...good, kind: "trends" as const },
      { ...good, document: { ...good.document, range: { preset: "next-week" } } },
      { ...good, document: { ...good.document, state: { route: "funnel", steps: [] } } },
      { ...good, document: { tab: "funnel" } },
      { ...good, document: { ...good.document, tab: "paths" } },
    ].map((analysis) => decodeAnalysis(analysis, today))
    for (const reason of reasons) expect(reason.ok).toBe(false)
    expect(!reasons[0]?.ok && reasons[0]?.reason).toContain("newer")
    expect(!reasons[1]?.ok && reasons[1]?.reason).toContain("cannot open as a funnel tab")
    expect(!reasons[2]?.ok && reasons[2]?.reason).toContain("next-week")
  })
})

describe("cohort analysis fields (EP-36)", () => {
  it("round-trips a weekly retention with start and return events", () => {
    const weekly = {
      ...retention,
      from: "2026-10-12",
      period: "week",
      days: [1, 2, 3, 4, 5, 6, 7],
      offsetsMode: "periods",
      startEvent: "user_registered",
      returnEvent: "feature_used",
      returnFilters: [{ terms: [{ dimension: "prop:plan", op: "eq", value: "pro" }] }],
    }
    const range = { from: weekly.from, to: weekly.to }
    const encoded = envelope(encodeAnalysis({ tabKind: "retention", state: weekly, range }))
    expect(encoded.document.state).toMatchObject({ period: "week", startEvent: "user_registered" })
    expect(decodeAnalysis(saved(encoded), today)).toEqual({
      ok: true,
      tabKind: "retention",
      state: weekly,
      title: "Saved",
    })
  })

  it("still opens a version-1 retention saved before the fields existed", () => {
    const old = {
      name: "Old",
      kind: "retention" as const,
      documentVersion: 1,
      document: {
        tab: "retention",
        range: { preset: "last-30-days" },
        state: { route: "retention", timeGrain: "day", filters: [], days: [1, 7, 14, 30] },
      },
    }
    const decoded = decodeAnalysis(old, today)
    expect(decoded.ok && decoded.state).not.toHaveProperty("period")
    expect(decoded.ok && decoded.state).toMatchObject({ days: [1, 7, 14, 30] })
  })
})

describe("suggestRange", () => {
  it("offers the preset the dates are today, else the dates", () => {
    expect(suggestRange(funnel, today)).toEqual({ preset: "last-30-days" })
    expect(suggestRange({ ...funnel, from: "2026-10-01" }, today)).toEqual({
      from: "2026-10-01",
      to: "2026-11-12",
    })
    expect(
      suggestRange({ route: "users", from: "2026-11-01", to: "2026-11-12" } as never, today),
    ).toEqual({
      preset: "this-month",
    })
  })
})

describe("canonicalDocument", () => {
  it("ignores key order and undefined values", () => {
    expect(canonicalDocument({ b: 1, a: { d: [2, 1], c: undefined } })).toBe(
      canonicalDocument({ a: { d: [2, 1] }, b: 1 }),
    )
    expect(canonicalDocument({ a: [1, 2] })).not.toBe(canonicalDocument({ a: [2, 1] }))
  })
})
