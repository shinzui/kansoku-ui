import { MAX_RETENTION_DAY, MAX_RETENTION_OFFSETS } from "@kansoku-ui/api"

import { badRequest } from "../problems"
import { enumParam, type ParsedQuery } from "../query"
import { between } from "../seed"
import { type Answer, assertWithinPoints, daysOf, groupsOf, type Point } from "./shared"

const DAY_MS = 86_400_000
const DEFAULT_OFFSETS = [1, 7, 14, 30]

function offsetsOf(query: ParsedQuery): number[] {
  const text = query.params.get("days")
  if (text === null) return DEFAULT_OFFSETS
  const offsets = text.split(",").map(Number)
  if (offsets.some((n) => !Number.isInteger(n) || n < 1 || n > MAX_RETENTION_DAY)) {
    throw badRequest(
      "invalid_retention_days",
      `offsets are positive and at most ${MAX_RETENTION_DAY}`,
    )
  }
  const unique = [...new Set(offsets)].toSorted((left, right) => left - right)
  if (unique.length > MAX_RETENTION_OFFSETS) {
    throw badRequest("too_many_retention_days", `at most ${MAX_RETENTION_OFFSETS} distinct offsets`)
  }
  return unique
}

/** About 45 %, 30 %, 22 %, and 15 % at offsets 1, 7, 14, and 30. */
function retained(offset: number, cumulative: boolean): number {
  const rate = 0.45 * offset ** -0.32
  return cumulative ? Math.min(0.95, rate * 1.3) : rate
}

export function retention(query: ParsedQuery): Answer {
  const offsets = offsetsOf(query)
  const mode = enumParam(query, "mode", ["on", "on_or_after"], "on")
  enumParam(query, "cohort", ["window", "lifetime"], "window")
  const cumulative = mode === "on_or_after"
  const horizon = offsets.at(-1) ?? 0
  const cohorts = daysOf(query.from, query.to)
  const groups = groupsOf(query)
  assertWithinPoints(cohorts.length * groups.length * (offsets.length + 1))
  const points: Point[] = []
  for (const [cohortIndex, cohort] of cohorts.entries()) {
    const start = new Date(`${cohort}T00:00:00Z`).getTime()
    /** An offset exists only when its whole UTC day has closed by `to` (the immature rule). */
    const mature = (offset: number) => start + (offset + 1) * DAY_MS <= query.to.getTime()
    for (const [groupIndex, group] of groups.entries()) {
      // Segments retain differently, or a chart comparing them would have nothing to show.
      const segment = groups.length > 1 ? between(0.7, 1.3, query.seed, "segment", groupIndex) : 1
      const size = Math.round(
        between(40, 400, query.seed, "size", cohortIndex, groupIndex) * query.cohortScale,
      )
      points.push({ bucket: null, group: { ...group, cohort, offset: "0" }, value: size })
      for (const offset of offsets) {
        if (!(cumulative ? mature(horizon) : mature(offset))) continue
        const noise = between(0.9, 1.1, query.seed, "offset", cohortIndex, groupIndex, offset)
        const value = Math.round(size * Math.min(1, retained(offset, cumulative) * segment * noise))
        points.push({ bucket: null, group: { ...group, cohort, offset: String(offset) }, value })
      }
    }
  }
  return { metric: "retention", points }
}
