import { z } from "zod"

import type { FilterTerm } from "../query/filters"
import { connectionOf } from "./relay"

/**
 * kansoku's users resource (its IR-17, delivered by
 * mori://shinzui/kansoku/plans/67-read-identified-users-profiles-and-event-history). The wire
 * names (`firstActivityAt`, `operation`, `identityEvidence`, ...) are translated here into the
 * UI-side names the Users screens use, so kansoku owns the wire and the screens own nothing of it.
 */

const traitScalar = z.union([z.string(), z.number(), z.boolean()])
export type TraitValue = z.infer<typeof traitScalar>

/** The six governed traits kansoku declares; a trait it adds later passes through untyped. */
export interface UserTraits {
  plan?: string
  signup_source?: string
  initial_plan?: string
  country?: string
  role?: string
  company_size?: number
  [trait: string]: TraitValue | undefined
}

/** The traits a directory row or a profile shows, in the order screens show them. */
export const GOVERNED_TRAITS = [
  "plan",
  "role",
  "country",
  "signup_source",
  "initial_plan",
  "company_size",
] as const
export type GovernedTrait = (typeof GOVERNED_TRAITS)[number]

/** A missing trait is omitted, never null: the record has only the traits that are set. */
const userTraits = z.record(z.string(), traitScalar).transform((traits) => traits as UserTraits)

/** An instant, or null when the user has no qualifying activity (identity events only). */
const activityAt = z.string().nullable()

export const userSummary = z
  .object({
    userId: z.string(),
    traits: userTraits,
    firstActivityAt: activityAt,
    lastActivityAt: activityAt,
  })
  .transform(({ userId, traits, firstActivityAt, lastActivityAt }) => ({
    userId,
    traits,
    firstSeenAt: firstActivityAt,
    lastSeenAt: lastActivityAt,
  }))
export type UserSummary = z.output<typeof userSummary>

export const userSummaryPage = connectionOf(userSummary)

export const traitObservation = z
  .object({
    value: traitScalar,
    observedAt: z.string(),
    operation: z.enum(["set", "set_once"]),
  })
  .transform(({ value, observedAt, operation }) => ({ value, observedAt, origin: operation }))
export type TraitObservation = z.output<typeof traitObservation>

export const EVIDENCE_KINDS = [
  "cookie",
  "device",
  "fingerprint",
  "email_hmac",
  "email_sha256",
] as const
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number]

const userOrganization = z.object({
  organizationId: z.string(),
  traits: z.record(z.string(), traitScalar),
})
export type UserOrganization = z.infer<typeof userOrganization>

export const userProfile = z
  .object({
    userId: z.string(),
    traits: z.record(z.string(), traitObservation),
    firstActivityAt: activityAt,
    lastActivityAt: activityAt,
    retainedEventCount: z.number().int().nonnegative(),
    identityEvidence: z.record(z.string(), z.number().int().nonnegative()),
    resolvedAnonymousCount: z.number().int().nonnegative(),
    organization: userOrganization.nullable(),
  })
  .transform((profile) => ({
    userId: profile.userId,
    traits: profile.traits as Partial<Record<GovernedTrait, TraitObservation>> &
      Record<string, TraitObservation | undefined>,
    firstSeenAt: profile.firstActivityAt,
    lastSeenAt: profile.lastActivityAt,
    /** Every retained event, bots and identity events included (activity extrema exclude them). */
    eventCount: profile.retainedEventCount,
    /** Distinct linked identifiers by kind; kansoku never sends the values themselves. */
    evidence: profile.identityEvidence as Partial<Record<EvidenceKind, number>>,
    stitchedAnonymousSubjects: profile.resolvedAnonymousCount,
    /** Current explicit membership: kansoku keeps one organisation per user, or none. */
    organization: profile.organization,
  }))
export type UserProfile = z.output<typeof userProfile>

const propertyValue = z.union([z.string(), z.number(), z.boolean(), z.null()])

export const userEvent = z.object({
  eventId: z.string(),
  eventName: z.string(),
  occurredAt: z.string(),
  source: z.string(),
  sourceService: z.string(),
  sessionId: z.string(),
  host: z.string().nullable(),
  path: z.string().nullable(),
  isPageView: z.boolean(),
  /** Declared scalar properties at the event's schema version only; never context or identifiers. */
  properties: z.record(z.string(), propertyValue),
})
export type UserEvent = z.infer<typeof userEvent>

export const userEventPage = connectionOf(userEvent)

export const userCounts = z.object({
  identified: z.number().int().nonnegative(),
  anonymous: z.number().int().nonnegative(),
})
export type UserCounts = z.infer<typeof userCounts>

export type UserOrder = "last_seen" | "first_seen"

/** What selects directory rows; the server function validates it and the client encodes it. */
export interface UserDirectoryInput {
  /** With `to`: users with activity in `[from, to)`. Activity extrema still span all history. */
  from?: string
  to?: string
  /** A literal, case-insensitive substring of the user ID. */
  search?: string
  order?: UserOrder
  /** Governed `user:<trait>` terms, ANDed; kansoku accepts at most eight. */
  traits?: FilterTerm[]
  cohort?: { id: string; op: "eq" | "neq" }
}

/** One user's history selection: optional range and event names (kansoku: 1..100 names). */
export interface UserEventsInput {
  from?: string
  to?: string
  eventNames?: string[]
  /**
   * Canonical hosts (sites), ANDed with `eventNames`; kansoku: 1..100 values, each passing
   * `isCanonicalHost`. Events without a host (server events) never match.
   */
  hosts?: string[]
}

/** The site list's selection: the history's, without its own dimension. */
export type UserHostsInput = Omit<UserEventsInput, "hosts">

/**
 * The sites one user has history on (kansoku's `GET /users/{id}/hosts`), ordered by event count
 * descending then host, with the null entry (events without a host) last. Zero-count hosts are
 * absent. `lastOccurredAt` is renamed `lastSeenAt` for screens, as the profile's extrema are.
 */
export const userHosts = z
  .object({
    hosts: z.array(
      z.object({
        host: z.string().nullable(),
        eventCount: z.number().int().nonnegative(),
        lastOccurredAt: z.string(),
      }),
    ),
  })
  .transform(({ hosts }) =>
    hosts.map((entry) => ({
      host: entry.host,
      eventCount: entry.eventCount,
      lastSeenAt: entry.lastOccurredAt,
    })),
  )
export type UserHost = z.output<typeof userHosts>[number]

/** kansoku's bounds for the users resource (its query guide, "Identified users, ..."). */
export const MAX_USER_TRAIT_FILTERS = 8
export const MAX_USER_SEARCH_LENGTH = 256
export const MAX_USER_EVENT_NAMES = 100
/** kansoku's bound on a `host` `in` term's values, counted before deduplication. */
export const MAX_USER_HOST_VALUES = 100
/** Above this many entries kansoku answers `user_hosts_too_large` rather than a partial list. */
export const MAX_USER_HOSTS = 1000
const MAX_HOST_LENGTH = 253

/**
 * kansoku's canonical host rule for a `host` term value: 1..253 characters, already lowercase,
 * no trailing dot, no whitespace and none of `/ : ? # @` (no scheme, port, path or userinfo).
 */
export function isCanonicalHost(value: string): boolean {
  return (
    value.length >= 1 &&
    value.length <= MAX_HOST_LENGTH &&
    value === value.toLowerCase() &&
    !value.endsWith(".") &&
    !/[\s/:?#@]/.test(value)
  )
}
