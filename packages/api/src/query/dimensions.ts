export const BUILTIN_DIMENSIONS = [
  "event_name",
  "source",
  "source_service",
  "host",
  "route",
  "organization",
] as const

/**
 * kansoku's filter-only dimension selecting identified users by their original, case-sensitive ID
 * after identity resolution (its IR-18). It cannot be grouped by, and it is not `user:<trait>`.
 */
export const USER_ID_DIMENSION = "user_id"

/** The selected user's own filter: one `eq` term in its own AND group. */
export function userFilterGroup(userId: string) {
  return { terms: [{ dimension: USER_ID_DIMENSION, op: "eq" as const, value: userId }] }
}

export const ENRICHMENT_DIMENSIONS = [
  "channel",
  "browser_family",
  "os_family",
  "device_class",
  "country_code",
  "is_bot",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "referrer_host",
  "entry_page",
  "exit_page",
] as const

/**
 * The attributes of a retained web session that `/metrics/page-views`, `/metrics/users` and
 * `/metrics/custom` accept as `session:<attribute>` (kansoku's IR-9): an event is selected or
 * grouped by the first touch of the visit it belongs to, not by its own request.
 */
export const SESSION_ATTRIBUTES = [
  "channel",
  "referrer_host",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "utm_term",
  "entry_page",
  "exit_page",
  "device_class",
  "browser_family",
  "os_family",
  "country_code",
  "event_name",
  "source",
  "source_service",
  "host",
  "route",
  "is_bot",
] as const
export type SessionAttribute = (typeof SESSION_ATTRIBUTES)[number]

export type BuiltinDimension =
  | (typeof BUILTIN_DIMENSIONS)[number]
  | (typeof ENRICHMENT_DIMENSIONS)[number]

/**
 * A grouping dimension. A template-literal union, so `"source"` and `"prop:plan"` type-check as
 * written and `"sorce"` does not; text from elsewhere goes through `parseDimension`.
 */
export type Dimension =
  | BuiltinDimension
  | `prop:${string}`
  | `user:${string}`
  | `org:${string}`
  | `cohort:${string}`
  | `session:${SessionAttribute}`

export type ParsedDimension =
  | { kind: "builtin"; name: BuiltinDimension }
  | { kind: "prop" | "user" | "org" | "cohort"; name: string }
  | { kind: "session"; name: SessionAttribute }

export type DimensionParse =
  | { ok: true; dimension: Dimension; parsed: ParsedDimension }
  | { ok: false; error: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const BUILTINS: ReadonlySet<string> = new Set([...BUILTIN_DIMENSIONS, ...ENRICHMENT_DIMENSIONS])
const SESSION: ReadonlySet<string> = new Set(SESSION_ATTRIBUTES)

export function parseDimension(text: string): DimensionParse {
  if (BUILTINS.has(text)) {
    return {
      ok: true,
      dimension: text as Dimension,
      parsed: { kind: "builtin", name: text as BuiltinDimension },
    }
  }
  const separator = text.indexOf(":")
  const prefix = separator === -1 ? "" : text.slice(0, separator)
  const name = separator === -1 ? "" : text.slice(separator + 1)
  if (prefix === "session") {
    if (!SESSION.has(name)) return { ok: false, error: `unknown session attribute "${text}"` }
    return {
      ok: true,
      dimension: text as Dimension,
      parsed: { kind: "session", name: name as SessionAttribute },
    }
  }
  if (prefix !== "prop" && prefix !== "user" && prefix !== "org" && prefix !== "cohort") {
    return { ok: false, error: `unknown dimension "${text}"` }
  }
  if (name.length === 0) return { ok: false, error: `dimension "${text}" has no name` }
  if (prefix === "cohort" && !UUID.test(name)) {
    return { ok: false, error: `cohort dimension "${text}" requires a UUID` }
  }
  return { ok: true, dimension: text as Dimension, parsed: { kind: prefix, name } }
}

export function isDimension(text: string): text is Dimension {
  return parseDimension(text).ok
}

export function formatDimension(parsed: ParsedDimension): Dimension {
  return (parsed.kind === "builtin" ? parsed.name : `${parsed.kind}:${parsed.name}`) as Dimension
}

/** `session:<attribute>`: the attribute of the visit an event belongs to. */
export function sessionDimension(attribute: SessionAttribute): Dimension {
  return `session:${attribute}`
}

export function isSessionDimension(dimension: string): dimension is `session:${SessionAttribute}` {
  return dimension.startsWith("session:") && parseDimension(dimension).ok
}
