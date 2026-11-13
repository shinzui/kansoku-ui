import {
  type EvidenceKind,
  KansokuError,
  MAX_USER_HOSTS,
  type UserHost,
  type UserProfile,
} from "@kansoku-ui/api"

import { formatNumber } from "@/lib/format"

const EVIDENCE_WORDS: Record<EvidenceKind, [singular: string, plural: string]> = {
  cookie: ["browser cookie", "browser cookies"],
  device: ["device ID", "device IDs"],
  fingerprint: ["fingerprint", "fingerprints"],
  email_hmac: ["email hash", "email hashes"],
  email_sha256: ["legacy email hash", "legacy email hashes"],
}

const EVIDENCE_ORDER: readonly EvidenceKind[] = [
  "cookie",
  "device",
  "email_hmac",
  "email_sha256",
  "fingerprint",
]

function listOf(parts: readonly string[]): string {
  if (parts.length <= 1) return parts.join("")
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`
}

/** "Linked by 2 browser cookies, 1 device ID and 1 email hash"; zero kinds are left out. */
export function describeEvidence(evidence: UserProfile["evidence"]): string {
  const parts = EVIDENCE_ORDER.flatMap((kind) => {
    const count = evidence[kind] ?? 0
    if (count <= 0) return []
    const [one, many] = EVIDENCE_WORDS[kind]
    return [`${count} ${count === 1 ? one : many}`]
  })
  return parts.length === 0
    ? "No linked identifiers are retained for this user."
    : `Linked by ${listOf(parts)}.`
}

/** How many anonymous visitors kansoku resolved to this user, and what that means for the history. */
export function describeStitching(count: number): string {
  if (count === 0) return "No anonymous visitors are stitched to this user."
  const visitors = count === 1 ? "1 anonymous visitor" : `${count} anonymous visitors`
  return `${visitors} stitched to this user; their earlier events appear in the history.`
}

/** `user_id: 42, plan: pro` for a history row's declared properties. */
export function describeProperties(properties: Record<string, unknown>): string {
  return Object.entries(properties)
    .map(([key, value]) => `${key}: ${String(value)}`)
    .join(", ")
}

const counted = (count: number, one: string, many: string) =>
  `${formatNumber(count, { compact: false })} ${count === 1 ? one : many}`

/** The site list's total for a selection: the selected sites' counts, or every entry's. */
export function historyTotal(hosts: readonly UserHost[], sites: readonly string[]): number {
  const selected =
    sites.length === 0 ? hosts : hosts.filter((entry) => sites.includes(entry.host ?? ""))
  return selected.reduce((sum, entry) => sum + entry.eventCount, 0)
}

/**
 * The history's summary line. With the site list's exact `total`: "Showing 50 of 312 retained
 * events, filtered by 2 events and 1 site, last 7 days". Without it (the site list is unavailable),
 * the page count alone when filtered, or the profile's retained count when not.
 */
export function describeHistorySummary({
  shown,
  total,
  retained,
  events,
  sites,
  period,
}: {
  shown: number
  /** The site list's sum, or null when the site list is not available. */
  total: number | null
  /** The profile's retained event count, the fallback total for an unfiltered history. */
  retained: number
  events: number
  sites: number
  /** The period's label, or undefined for all history. */
  period: string | undefined
}): string {
  const parts = [
    ...(events > 0 ? [counted(events, "event", "events")] : []),
    ...(sites > 0 ? [counted(sites, "site", "sites")] : []),
  ]
  const tail = `${parts.length > 0 ? `, filtered by ${parts.join(" and ")}` : ""}${period ? `, ${period.toLowerCase()}` : ""}`
  if (total !== null) {
    return `Showing ${formatNumber(shown, { compact: false })} of ${formatNumber(total, { compact: false })} retained events${tail}`
  }
  if (tail.length > 0) return `${counted(shown, "event", "events")} on this page${tail}`
  return `Showing ${formatNumber(shown, { compact: false })} of ${formatNumber(retained, { compact: false })} retained events`
}

/** Why the site control is disabled, from the site list's failure. */
export function siteListUnavailableReason(error: Error): string {
  if (error instanceof KansokuError) {
    if (error.status === 404 && error.code !== "user_not_found") {
      return "Filtering by site needs a newer kansoku"
    }
    if (error.code === "user_hosts_too_large") {
      return `This user has events on more than ${formatNumber(MAX_USER_HOSTS, { compact: false })} sites`
    }
  }
  return error.message
}

/** Does this failure mean kansoku has no site list, so it cannot filter a history by site either? */
export function siteListUnsupported(error: Error | null): boolean {
  return error instanceof KansokuError && error.status === 404 && error.code !== "user_not_found"
}
