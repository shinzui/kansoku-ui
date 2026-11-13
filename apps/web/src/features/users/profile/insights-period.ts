import { type CalendarDate, parseDate } from "@internationalized/date"
import { type DateRange, type RangePresetId, rangePresets } from "@kansoku-ui/api"

/** The Activity section's choices; aggregates use complete UTC days only (ADR-12). */
export const INSIGHT_PRESETS: readonly RangePresetId[] = [
  "last-7-days",
  "last-30-days",
  "last-90-days",
  "year-to-date",
]
export const DEFAULT_INSIGHT_PRESET: RangePresetId = "last-90-days"

/** The UTC day of an ISO instant. */
export function dayOf(instant: string): CalendarDate {
  return parseDate(instant.slice(0, 10))
}

export type InsightPeriod =
  | { kind: "period"; range: DateRange; clamped: boolean }
  /** The user's first activity is today, so no complete day holds any of it yet. */
  | { kind: "too-new" }

/**
 * The preset's complete days, starting no earlier than the user's first active day, so a new user
 * is not shown months of nothing. A user without activity keeps the preset as it is.
 */
export function insightPeriod(
  preset: RangePresetId,
  today: CalendarDate,
  firstSeenAt: string | null,
): InsightPeriod {
  const choice =
    rangePresets.find((candidate) => candidate.id === preset) ??
    rangePresets.find((candidate) => candidate.id === DEFAULT_INSIGHT_PRESET)
  const range = choice
    ? choice.range(today, true)
    : { from: today.subtract({ days: 90 }), to: today }
  if (firstSeenAt === null) return { kind: "period", range, clamped: false }
  const first = dayOf(firstSeenAt)
  if (first.compare(today) >= 0) return { kind: "too-new" }
  if (first.compare(range.from) <= 0) return { kind: "period", range, clamped: false }
  if (first.compare(range.to) >= 0) return { kind: "period", range, clamped: false }
  return { kind: "period", range: { from: first, to: range.to }, clamped: true }
}

/**
 * The user's first complete UTC day, where their first session's arrival is read; null while that
 * day is still today.
 */
export function firstDayRange(firstSeenAt: string | null, today: CalendarDate): DateRange | null {
  if (firstSeenAt === null) return null
  const from = dayOf(firstSeenAt)
  const to = from.add({ days: 1 })
  return to.compare(today) > 0 ? null : { from, to }
}
