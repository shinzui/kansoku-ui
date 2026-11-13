import type { CalendarDate } from "@internationalized/date"
import { startOfMonth, startOfWeek } from "@internationalized/date"

import type { MetricQuery, RetentionPeriod } from "./model"

/** The largest offset each period accepts (kansoku's IR-20, as delivered). */
export const MAX_RETENTION_PERIOD_OFFSET: Record<RetentionPeriod, number> = {
  day: 365,
  week: 52,
  month: 12,
}

/** The offsets kansoku answers when `days` is absent: they differ by period. */
export const DEFAULT_RETENTION_OFFSETS: Record<RetentionPeriod, readonly number[]> = {
  day: [1, 7, 14, 30],
  week: [1, 2, 4, 8],
  month: [1, 3, 6, 12],
}

/** The first day of the period holding `date`: itself, the Monday on or before it, or the 1st. */
export function periodStart(date: CalendarDate, period: RetentionPeriod): CalendarDate {
  if (period === "week") return startOfWeek(date, "en-GB")
  if (period === "month") return startOfMonth(date)
  return date
}

/** The day after the period that starts at `start`. */
export function periodEnd(start: CalendarDate, period: RetentionPeriod): CalendarDate {
  if (period === "week") return start.add({ weeks: 1 })
  if (period === "month") return start.add({ months: 1 })
  return start.add({ days: 1 })
}

export function retentionPeriodOf(query: MetricQuery): RetentionPeriod {
  return query.route === "retention" ? (query.period ?? "day") : "day"
}

/** A weekly or monthly retention query starts on its period's first day; others are unchanged. */
export function alignRetentionQuery<Query extends MetricQuery>(query: Query): Query {
  if (query.route !== "retention") return query
  const period = query.period ?? "day"
  if (period === "day") return query
  const from = periodStart(query.from, period)
  return from.compare(query.from) === 0 ? query : { ...query, from }
}
