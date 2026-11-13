import {
  DEFAULT_RETENTION_OFFSETS,
  type FilterGroup,
  MAX_RETENTION_DAY,
  MAX_RETENTION_OFFSETS,
  MAX_RETENTION_PERIOD_OFFSET,
  type RetentionPeriod,
  validateFilterGroups,
} from "@kansoku-ui/api"

import { badRequest } from "../problems"
import { enumParam, type ParsedQuery, parseFilters, seedWithout } from "../query"
import { between } from "../seed"
import { type Answer, assertWithinPoints, daysOf, groupsOf, type Point } from "./shared"

const DAY_MS = 86_400_000
/** kansoku's event-name grammar for `startEvent` and `returnEvent`, after trimming. */
const EVENT_NAME = /^[a-z0-9_.:-]{1,128}$/
/** IR-20's side parameters: they scale an answer, but do not reseed it. */
const SIDE_PARAMETERS = ["startEvent", "returnEvent", "startFilter", "returnFilter"]

function offsetsOf(query: ParsedQuery, period: RetentionPeriod): number[] {
  const text = query.params.get("days")
  if (text === null) return [...DEFAULT_RETENTION_OFFSETS[period]]
  const largest = Math.min(MAX_RETENTION_DAY, MAX_RETENTION_PERIOD_OFFSET[period])
  const offsets = text.split(",").map(Number)
  if (offsets.some((n) => !Number.isInteger(n) || n < 1 || n > largest)) {
    throw badRequest("invalid_retention_days", `offsets are positive and at most ${largest}`)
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

const iso = (time: number) => new Date(time).toISOString().slice(0, 10)

/** The start of the period `count` periods after `start` (a UTC midnight). */
function advance(start: number, period: RetentionPeriod, count: number): number {
  if (period === "day") return start + count * DAY_MS
  if (period === "week") return start + count * 7 * DAY_MS
  const date = new Date(start)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + count, 1)
}

/** Period starts from `from` (which must be a period's first day) up to the last before `to`. */
function cohortsOf(query: ParsedQuery, period: RetentionPeriod): string[] {
  if (period === "day") return daysOf(query.from, query.to)
  const from = query.from
  const aligned = period === "week" ? from.getUTCDay() === 1 : from.getUTCDate() === 1
  if (!aligned) {
    throw badRequest(
      "invalid_retention_period",
      period === "week" ? "a weekly from is a Monday" : "a monthly from is the 1st of a month",
    )
  }
  const cohorts: string[] = []
  for (let start = from.getTime(); start < query.to.getTime(); start = advance(start, period, 1)) {
    cohorts.push(iso(start))
  }
  return cohorts
}

/**
 * Saved cohorts, traits, user IDs and visits select people or sessions; a side filter selects
 * only its side's events, so kansoku rejects them there, inside OR groups too.
 */
function sideFilters(query: ParsedQuery, name: string): FilterGroup[] {
  const groups = parseFilters(query.params.getAll(name))
  for (const group of groups) {
    for (const term of group.terms) {
      const dimension = term.dimension
      if (
        dimension === "cohort" ||
        dimension === "user_id" ||
        ["cohort:", "user:", "org:", "session:"].some((prefix) => dimension.startsWith(prefix))
      ) {
        throw badRequest(
          "invalid_retention_filter",
          "side filters accept event dimensions and properties; subject and session selectors belong in shared filters",
        )
      }
    }
  }
  return groups
}

function eventOf(query: ParsedQuery, name: string): string | null {
  const text = query.params.get(name)
  if (text === null) return null
  const event = text.trim()
  if (!EVENT_NAME.test(event)) {
    throw badRequest(
      "invalid_retention_event",
      "event names require 1..128 lowercase ASCII letters, digits, underscore, dot, colon or hyphen",
    )
  }
  return event
}

export function retention(query: ParsedQuery): Answer {
  const period = enumParam(query, "period", ["day", "week", "month"] as const, "day")
  const offsets = offsetsOf(query, period)
  const mode = enumParam(query, "mode", ["on", "on_or_after"], "on")
  enumParam(query, "cohort", ["window", "lifetime"], "window")
  const cumulative = mode === "on_or_after"
  const horizon = offsets.at(-1) ?? 0
  const cohorts = cohortsOf(query, period)
  const groups = groupsOf(query)
  assertWithinPoints(cohorts.length * groups.length * (offsets.length + 1))

  const startFilters = sideFilters(query, "startFilter")
  const returnFilters = sideFilters(query, "returnFilter")
  // The shared and side filters spend one budget of groups and bytes between them.
  const [budget] = validateFilterGroups([...query.filters, ...startFilters, ...returnFilters])
  if (budget) throw badRequest("invalid_filter", budget.message)
  // Arbitrary but deterministic, so choosing an event visibly changes the answer.
  const startScale = (eventOf(query, "startEvent") ? 0.5 : 1) * 0.8 ** startFilters.length
  const returnScale = (eventOf(query, "returnEvent") ? 0.6 : 1) * 0.8 ** returnFilters.length
  const seed = SIDE_PARAMETERS.some((name) => query.params.has(name))
    ? seedWithout(query, SIDE_PARAMETERS)
    : query.seed
  const periodDays = period === "day" ? 1 : period === "week" ? 7 : 30
  // Some people are active on several days of a period, so a period is not N days of people.
  const sizeScale = period === "day" ? 1 : periodDays * 0.6

  const points: Point[] = []
  for (const [cohortIndex, cohort] of cohorts.entries()) {
    const start = new Date(`${cohort}T00:00:00Z`).getTime()
    /** An offset exists only when its whole period has closed by `to` (the immature rule). */
    const mature = (offset: number) => advance(start, period, offset + 1) <= query.to.getTime()
    for (const [groupIndex, group] of groups.entries()) {
      // Segments retain differently, or a chart comparing them would have nothing to show.
      const segment = groups.length > 1 ? between(0.7, 1.3, seed, "segment", groupIndex) : 1
      const size = Math.round(
        between(40, 400, seed, "size", cohortIndex, groupIndex) *
          query.cohortScale *
          sizeScale *
          startScale,
      )
      points.push({ bucket: null, group: { ...group, cohort, offset: "0" }, value: size })
      for (const offset of offsets) {
        if (!(cumulative ? mature(horizon) : mature(offset))) continue
        const noise = between(0.9, 1.1, seed, "offset", cohortIndex, groupIndex, offset)
        // Anyone active at any time in a longer period counts, so its rate is higher.
        const rate =
          period === "day"
            ? retained(offset, cumulative)
            : Math.min(0.95, retained(offset * periodDays, cumulative) * 1.6)
        const value = Math.round(size * Math.min(1, rate * segment * noise * returnScale))
        points.push({ bucket: null, group: { ...group, cohort, offset: String(offset) }, value })
      }
    }
  }
  return { metric: "retention", points }
}
