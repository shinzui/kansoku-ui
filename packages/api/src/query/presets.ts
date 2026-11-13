import {
  type CalendarDate,
  today as todayIn,
  startOfMonth,
  startOfYear,
} from "@internationalized/date"

export interface DateRange {
  from: CalendarDate
  to: CalendarDate
}

export type RangePresetId =
  | "last-7-days"
  | "last-14-days"
  | "last-30-days"
  | "last-90-days"
  | "this-month"
  | "last-month"
  | "year-to-date"

export interface RangePreset {
  id: RangePresetId
  label: string
  /** The half-open range; a closed-day route's range ends at `today`, never after it. */
  range: (today: CalendarDate, closedDay: boolean) => DateRange
}

function lastDays(days: number) {
  return (today: CalendarDate): DateRange => ({ from: today.subtract({ days }), to: today })
}

/** `[start, today + 1)`, or `[start, today)` on closed-day routes (never an empty range). */
function sinceStart(start: CalendarDate, today: CalendarDate, closedDay: boolean): DateRange {
  if (!closedDay) return { from: start, to: today.add({ days: 1 }) }
  return { from: start.compare(today) === 0 ? today.subtract({ days: 1 }) : start, to: today }
}

export const rangePresets: readonly RangePreset[] = [
  { id: "last-7-days", label: "Last 7 days", range: lastDays(7) },
  { id: "last-14-days", label: "Last 14 days", range: lastDays(14) },
  { id: "last-30-days", label: "Last 30 days", range: lastDays(30) },
  { id: "last-90-days", label: "Last 90 days", range: lastDays(90) },
  {
    id: "this-month",
    label: "This month",
    range: (today, closedDay) => sinceStart(startOfMonth(today), today, closedDay),
  },
  {
    id: "last-month",
    label: "Last month",
    range: (today) => {
      const start = startOfMonth(today)
      return { from: start.subtract({ months: 1 }), to: start }
    },
  },
  {
    id: "year-to-date",
    label: "Year to date",
    range: (today, closedDay) => sinceStart(startOfYear(today), today, closedDay),
  },
]

/** The preset `range` is today, or null; ranges compare as `YYYY-MM-DD` strings. */
export function presetIdOf(
  range: { from: string; to: string },
  today: CalendarDate,
  closedDay: boolean,
): RangePresetId | null {
  for (const preset of rangePresets) {
    const { from, to } = preset.range(today, closedDay)
    if (from.toString() === range.from && to.toString() === range.to) return preset.id
  }
  return null
}

export function rangePreset(id: string): RangePreset | undefined {
  return rangePresets.find((preset) => preset.id === id)
}

/** Today's UTC calendar date: kansoku's date ranges and closed-day rule are UTC. */
export function todayUtc(): CalendarDate {
  return todayIn("UTC")
}
