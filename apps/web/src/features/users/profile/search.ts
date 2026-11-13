import type { CalendarDate } from "@internationalized/date"
import { CONVERSION_EVENT_NAME, isCanonicalHost, MAX_RELAY_PAGE } from "@kansoku-ui/api"
import { z } from "zod"

/** The history's own selection: event names (at most 20) and a period. */
export const MAX_HISTORY_EVENTS = 20
/** The history selects at most 20 sites, as it does event names; kansoku itself accepts 100. */
export const MAX_HISTORY_SITES = 20
export const HISTORY_PAGE_SIZE = 50

export const HISTORY_PERIODS = ["all", "7d", "30d", "90d"] as const
export type HistoryPeriod = (typeof HISTORY_PERIODS)[number]

export const HISTORY_PERIOD_LABELS: Record<HistoryPeriod, string> = {
  all: "All history",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  "90d": "Last 90 days",
}

const pageSize = z.number().int().min(1).max(MAX_RELAY_PAGE).optional().catch(undefined)
const cursor = z.string().max(1024).optional().catch(undefined)

/**
 * The URL of `/users/$userId`: the history's filters and page, so a filtered history is a link.
 * `events` is a comma-separated list of event names and `sites` one of canonical hosts.
 * Malformed fields are dropped.
 */
export const profileSearchSchema = z.object({
  events: z.string().max(4096).optional().catch(undefined),
  sites: z.string().max(8192).optional().catch(undefined),
  period: z.enum(HISTORY_PERIODS).optional().catch(undefined),
  first: pageSize,
  after: cursor,
  last: pageSize,
  before: cursor,
})
export type ProfileSearch = z.infer<typeof profileSearchSchema>

/** Valid, distinct names in order; anything past the twentieth is dropped. */
export function parseEventNames(text: string | undefined): string[] {
  if (!text) return []
  const names: string[] = []
  for (const name of text.split(",")) {
    if (!CONVERSION_EVENT_NAME.test(name) || names.includes(name)) continue
    names.push(name)
    if (names.length === MAX_HISTORY_EVENTS) break
  }
  return names
}

export function formatEventNames(names: readonly string[]): string | undefined {
  return names.length === 0 ? undefined : names.join(",")
}

/** Canonical, distinct hosts in order; anything past the twentieth is dropped. */
export function parseSites(text: string | undefined): string[] {
  if (!text) return []
  const hosts: string[] = []
  for (const host of text.split(",")) {
    if (!isCanonicalHost(host) || hosts.includes(host)) continue
    hosts.push(host)
    if (hosts.length === MAX_HISTORY_SITES) break
  }
  return hosts
}

export function formatSites(hosts: readonly string[]): string | undefined {
  return hosts.length === 0 ? undefined : hosts.join(",")
}

const PERIOD_DAYS: Record<Exclude<HistoryPeriod, "all">, number> = { "7d": 7, "30d": 30, "90d": 90 }

/**
 * The history's range: the last N UTC days through today, since a history is not an aggregate and
 * today's events belong in it (ADR-12 restricts aggregates only). `undefined` for all history.
 */
export function historyRange(
  period: HistoryPeriod | undefined,
  today: CalendarDate,
): { from: string; to: string } | undefined {
  if (period === undefined || period === "all") return undefined
  const to = today.add({ days: 1 })
  return { from: to.subtract({ days: PERIOD_DAYS[period] }).toString(), to: to.toString() }
}

/** A change to the history's filters starts it again from its first page. */
export function withoutHistoryPage(search: ProfileSearch): ProfileSearch {
  const { first: _first, after: _after, last: _last, before: _before, ...rest } = search
  return rest
}
