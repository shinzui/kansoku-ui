import { MAX_FUNNEL_WINDOW_SECONDS, MAX_PATH_STEPS, MAX_PATH_TOP } from "@kansoku-ui/api"

import { badRequest } from "../problems"
import type { ParsedQuery } from "../query"
import { between } from "../seed"
import type { Answer, Point } from "./shared"

const EVENT_NAMES = [
  "page_view",
  "onboarding_started",
  "feature_used",
  "subscription_started",
  "payment_completed",
  "page_leave",
]
const ROUTE_NAMES = ["/", "/pricing", "/docs", "/signup", "/checkout", "/blog"]

function invalid(detail: string) {
  return badRequest("invalid_path_options", detail)
}

function intParam(
  query: ParsedQuery,
  name: string,
  fallback: number,
  low: number,
  high: number,
): number {
  const text = query.params.get(name)
  if (text === null) return fallback
  const value = Number(text)
  if (!Number.isInteger(value) || value < low || value > high) {
    throw invalid(`${name} is ${low}..${high}`)
  }
  return value
}

function listParam(query: ParsedQuery, name: string): string[] {
  const text = query.params.get(name)
  return text === null ? [] : text.split(",").filter((entry) => entry.length > 0)
}

interface Transition {
  from: string
  to: string
  value: number
}

function byRank(left: Transition, right: Transition): number {
  return (
    right.value - left.value ||
    left.from.localeCompare(right.from) ||
    left.to.localeCompare(right.to)
  )
}

export function paths(query: ParsedQuery): Answer {
  const by = query.params.get("by") ?? "event"
  if (by !== "event" && by !== "route") throw invalid("by is event or route")
  const start = query.params.get("start")
  const end = query.params.get("end")
  if (start !== null && end !== null) throw invalid("start and end are mutually exclusive")
  if (by === "event" && start === null && end === null) {
    throw invalid("event mode requires start or end")
  }
  if (by === "route" && [start, end].some((anchor) => anchor !== null && !anchor.startsWith("/"))) {
    throw invalid("route anchors begin with /")
  }
  const steps = intParam(query, "steps", 5, 1, MAX_PATH_STEPS)
  const top = intParam(query, "top", 10, 1, MAX_PATH_TOP)
  intParam(query, "window", 0, 1, MAX_FUNNEL_WINDOW_SECONDS)

  const allow = listParam(query, "events")
  const deny = new Set(listParam(query, "exclude"))
  const base = by === "route" ? ROUTE_NAMES : allow.length > 0 ? allow : EVENT_NAMES
  const names = base.filter((name) => !deny.has(name))
  const anchor = start ?? end ?? names[0] ?? "(end)"

  const points: Point[] = []
  let sources = [anchor]
  let remaining = Math.round(between(400, 2000, query.seed, "paths", "users") * query.cohortScale)
  for (let step = 1; step <= steps; step += 1) {
    const candidates: Transition[] = []
    for (const [sourceIndex, from] of sources.entries()) {
      for (const [targetIndex, to] of names.entries()) {
        if (by === "route" && from === to) continue // Consecutive identical paths collapse.
        const weight = between(0.05, 1, query.seed, "paths", step, sourceIndex, targetIndex)
        candidates.push({ from, to, value: weight })
      }
    }
    const total = candidates.reduce((sum, candidate) => sum + candidate.value, 0)
    const ranked = candidates
      .map((candidate) => ({
        ...candidate,
        value: Math.max(1, Math.round((candidate.value / total) * remaining)),
      }))
      .toSorted(byRank)
    // Users exhaust on the last step: `(end)` always takes one of the kept slots there.
    const ending = step === steps
    const kept = ranked.slice(0, ending ? top - 1 : top)
    const dropped = ranked.slice(kept.length)
    if (ending) {
      const leaving = dropped.shift() ?? { from: sources[0] ?? anchor, value: 1 }
      kept.push({ from: leaving.from, to: "(end)", value: leaving.value })
    }
    const folded = dropped.reduce((sum, candidate) => sum + candidate.value, 0)
    const rows = [...kept]
    if (folded > 0) rows.push({ from: "(other)", to: "(other)", value: folded })
    for (const row of rows.toSorted(byRank)) {
      points.push({
        bucket: null,
        group: { step: String(step), from: row.from, to: row.to },
        value: row.value,
      })
    }
    sources = kept
      .map((row) => row.to)
      .filter((to, index, all) => to !== "(end)" && all.indexOf(to) === index)
      .slice(0, 3)
    if (sources.length === 0) break
    remaining = Math.round(remaining * between(0.55, 0.8, query.seed, "paths", "decay", step))
  }
  return { metric: "paths", points }
}
