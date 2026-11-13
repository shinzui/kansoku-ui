import type { CalendarDate } from "@internationalized/date"
import type { AnalysisInput } from "@kansoku-ui/api"

import type { KeyEvent } from "@/features/reports/key-events/convention"
import { VISITOR_EVENT } from "@/features/reports/key-events/convention"

import { encodeAnalysis, resolveRange, type SaveableTabKind } from "./document"

/** How many conversion goals get a starter funnel; more would crowd an empty library. */
export const MAX_STARTER_FUNNELS = 2

const RANGE = { preset: "last-30-days" } as const

interface Starter {
  name: string
  description: string
  tabKind: SaveableTabKind
  state: Record<string, unknown>
}

const BASE: readonly Starter[] = [
  {
    name: "Daily active users",
    description: "People active each day.",
    tabKind: "metric",
    state: { route: "users", timeGrain: "day", filters: [] },
  },
  {
    name: "Weekly active users",
    description: "People active in the seven days up to each day.",
    tabKind: "metric",
    state: { route: "users", window: "rolling7", timeGrain: "day", filters: [] },
  },
  {
    name: "Monthly active users",
    description: "People active in the thirty days up to each day.",
    tabKind: "metric",
    state: { route: "users", window: "rolling30", timeGrain: "day", filters: [] },
  },
  {
    name: "Page views",
    description: "Every page viewed, per day.",
    tabKind: "metric",
    state: { route: "page-views", timeGrain: "day", filters: [] },
  },
  {
    name: "New visitor retention",
    description: "How many first-time visitors come back after 1, 7, 14 and 30 days.",
    tabKind: "retention",
    state: { route: "retention", timeGrain: "day", filters: [], days: [1, 7, 14, 30] },
  },
]

function funnelFor(goal: Pick<KeyEvent, "event">): Starter {
  return {
    name: `Visit to ${goal.event}`,
    description: `From a page view to ${goal.event}, a conversion goal.`,
    tabKind: "funnel",
    state: { route: "funnel", filters: [], steps: [VISITOR_EVENT, goal.event] },
  }
}

/**
 * The analyses "Add starter analyses" saves, all over the last 30 days: active users by day,
 * week and month, page views, new-visitor retention, and a funnel per conversion goal (at most
 * two). Each is encoded exactly as a save from its tab would be.
 */
export function starterAnalyses(
  goals: readonly Pick<KeyEvent, "event" | "role">[],
  today: CalendarDate,
): AnalysisInput[] {
  const funnels = goals
    .filter((goal) => goal.role === "conversion" && goal.event !== VISITOR_EVENT)
    .slice(0, MAX_STARTER_FUNNELS)
    .map(funnelFor)
  return [...BASE, ...funnels].map((starter) => {
    const dates = resolveRange(RANGE, starter.state, today)
    const encoded = encodeAnalysis({
      tabKind: starter.tabKind,
      state: { ...starter.state, ...dates },
      range: RANGE,
    })
    if (!encoded.ok) throw new Error(`starter ${starter.name}: ${encoded.reason}`)
    return {
      name: starter.name,
      description: starter.description,
      kind: encoded.kind,
      documentVersion: encoded.documentVersion,
      document: encoded.document,
    }
  })
}
