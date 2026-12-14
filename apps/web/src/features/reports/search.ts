import { type CalendarDate, parseDate } from "@internationalized/date"
import { type DateRange, MAX_RANGE_DAYS, type TimeGrain } from "@kansoku-ui/api"
import { z } from "zod"

/** A half-open UTC range of whole days, `[from, to)`. */
export type Period = DateRange

/** The dimensions a report can be filtered by, in the order a reader meets them. */
export const REPORT_DIMENSION_IDS = [
  "channel",
  "referrer_host",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "entry_page",
  "host",
  "route",
  "country_code",
  "device_class",
  "browser_family",
  "os_family",
] as const
export type ReportDimension = (typeof REPORT_DIMENSION_IDS)[number]

/**
 * How kansoku attributes a dimension. `acquisition` is a session's first touch, known only to the
 * sessions and acquisition routes; `visit` is the same on every event of a visit (the device and
 * where it came from); `page` is the page of one event. `site` is the URL host: an event's own,
 * and on the sessions and acquisition routes the host of the session's first page, so a visit that
 * crosses sites counts under the one it started on.
 */
export type DimensionKind = "acquisition" | "visit" | "page" | "site"

export const REPORT_DIMENSIONS: Record<ReportDimension, { label: string; kind: DimensionKind }> = {
  channel: { label: "Channel", kind: "acquisition" },
  referrer_host: { label: "Referrer", kind: "acquisition" },
  utm_source: { label: "UTM source", kind: "acquisition" },
  utm_medium: { label: "UTM medium", kind: "acquisition" },
  utm_campaign: { label: "UTM campaign", kind: "acquisition" },
  entry_page: { label: "Entry page", kind: "acquisition" },
  host: { label: "Site", kind: "site" },
  route: { label: "Page", kind: "page" },
  country_code: { label: "Country", kind: "visit" },
  device_class: { label: "Device", kind: "visit" },
  browser_family: { label: "Browser", kind: "visit" },
  os_family: { label: "OS", kind: "visit" },
}

/** The main chart's measure; `visitors` is the default and so never in the URL. */
export const REPORT_MEASURES = ["visitors", "page-views", "sessions"] as const
export type ReportMeasure = (typeof REPORT_MEASURES)[number]

export const MAX_REPORT_FILTERS = 8

const reportFilterSchema = z.object({
  dimension: z.enum(REPORT_DIMENSION_IDS),
  /** `null` is "not set", kansoku's `unset`. */
  value: z.string().max(512).nullable(),
})
export type ReportFilter = z.infer<typeof reportFilterSchema>

/** A Meibo principal ID, as Meibo writes a team's (`team_…`); the server checks it again. */
export const MEIBO_ID = /^[a-z]+_[0-9a-z]{1,64}$/

/**
 * The URL of every Reports route. A malformed field is dropped rather than failing the page; the
 * period's own validity is judged by `resolvePeriod`, which says when it fell back. TanStack Router
 * writes arrays and objects as JSON, so `filter` is URL-encoded JSON.
 */
export const reportSearchSchema = z.object({
  from: z.string().max(10).optional().catch(undefined),
  to: z.string().max(10).optional().catch(undefined),
  filter: z.array(reportFilterSchema).max(MAX_REPORT_FILTERS).optional().catch(undefined),
  measure: z.enum(REPORT_MEASURES).optional().catch(undefined),
  /**
   * A Meibo team (ADR-17): every figure counts only its members, through the server's `withTeam`.
   * A figure whose route cannot take a user filter says it is not available for a team.
   */
  team: z.string().regex(MEIBO_ID).optional().catch(undefined),
})
export type ReportSearch = z.infer<typeof reportSearchSchema>

export const DEFAULT_PERIOD_DAYS = 30
/** Above this many days a period is drawn by week, so a chart stays readable. */
export const DAILY_GRAIN_MAX_DAYS = 92

export type ReportPeriodPolicy = "closed-days" | "include-today"

/** Only the Health tab accepts an unfinished UTC day; segments remain complete-day reports. */
export function reportPeriodPolicy(pathname: string): ReportPeriodPolicy {
  return pathname.replace(/\/$/, "") === "/reports/health" ? "include-today" : "closed-days"
}

export interface ResolvedPeriod {
  isPartial: boolean
  canCompare: boolean
  /** The request crossed a complete-day boundary, even if it left no usable days. */
  closedDayAdjustment?: boolean
  current: Period
  previous: Period
  /** Set when the URL's period could not be used as written. */
  notice?: "invalid" | "clamped"
}

function parseDay(text: string | undefined): CalendarDate | null {
  if (text === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
  try {
    const date = parseDate(text)
    return date.toString() === text ? date : null
  } catch {
    return null
  }
}

function withPrevious(current: Period, today: CalendarDate): ResolvedPeriod {
  const days = current.to.compare(current.from)
  return {
    current,
    previous: { from: current.from.subtract({ days }), to: current.from },
    isPartial: current.to.compare(today) > 0,
    canCompare: current.to.compare(today) <= 0,
  }
}

/** The last thirty closed days: complete UTC days, the same for every figure. */
export function defaultPeriod(today: CalendarDate): Period {
  return { from: today.subtract({ days: DEFAULT_PERIOD_DAYS }), to: today }
}

/**
 * The period a report shows and the one before it, of the same length. A period ends no later than
 * the policy's maximum end and spans 1 to 366 days; anything else falls back to the default.
 */
export function resolvePeriod(
  search: Pick<ReportSearch, "from" | "to">,
  today: CalendarDate,
  policy: ReportPeriodPolicy = "closed-days",
): ResolvedPeriod {
  if (search.from === undefined && search.to === undefined) {
    return withPrevious(defaultPeriod(today), today)
  }
  const from = parseDay(search.from)
  let to = parseDay(search.to)
  if (from === null || to === null || from.compare(to) >= 0) {
    return { ...withPrevious(defaultPeriod(today), today), notice: "invalid" }
  }
  const closedDayAdjustment = policy === "closed-days" && to.compare(today) > 0
  const adjustment = closedDayAdjustment ? { closedDayAdjustment: true } : {}
  const maximumEnd = policy === "include-today" ? today.add({ days: 1 }) : today
  let clamped = false
  if (to.compare(maximumEnd) > 0) {
    to = maximumEnd
    clamped = true
  }
  if (from.compare(to) >= 0) {
    return { ...withPrevious(defaultPeriod(today), today), ...adjustment, notice: "invalid" }
  }
  let start = from
  if (to.compare(start) > MAX_RANGE_DAYS) {
    start = to.subtract({ days: MAX_RANGE_DAYS })
    clamped = true
  }
  const resolved = { ...withPrevious({ from: start, to }, today), ...adjustment }
  return clamped ? { ...resolved, notice: "clamped" } : resolved
}

/** Day buckets up to about a quarter, weeks beyond. */
export function grainFor(period: Period): TimeGrain {
  return period.to.compare(period.from) <= DAILY_GRAIN_MAX_DAYS ? "day" : "week"
}

const CHANNEL_LABELS: Record<string, string> = {
  organic_search: "Organic search",
  paid_search: "Paid search",
  paid_social: "Paid social",
  organic_social: "Organic social",
  email: "Email",
  referral: "Referral",
  other_campaign: "Other campaign",
  // Referrals from AI assistants (ChatGPT, Gemini, …), kansoku's channel rule version 2 (IR-6).
  ai_assistant: "AI assistants",
  other: "Other",
  direct: "Direct",
}

const NONE_WHEN_UNSET: ReadonlySet<ReportDimension> = new Set([
  "referrer_host",
  "utm_source",
  "utm_medium",
  "utm_campaign",
])

/** A dimension value as a reader sees it. */
export function valueLabel(dimension: ReportDimension | string, value: string | null): string {
  if (value === null) {
    // A visit with no referrer typed the address or followed a link that sent none.
    if (dimension === "referrer_host") return "Direct / none"
    // kansoku has no host for an event without a URL, such as one sent from a server.
    if (dimension === "host") return "No site"
    return NONE_WHEN_UNSET.has(dimension as ReportDimension) ? "None" : "Unknown"
  }
  if (dimension === "channel") return CHANNEL_LABELS[value] ?? value
  return value === "" ? "(empty)" : value
}

/** `Channel: Organic search`. */
export function filterLabel(filter: ReportFilter): string {
  return `${REPORT_DIMENSIONS[filter.dimension].label}: ${valueLabel(filter.dimension, filter.value)}`
}
