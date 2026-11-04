export const BUILTIN_DIMENSIONS = [
  "event_name",
  "source",
  "source_service",
  "host",
  "route",
  "organization",
] as const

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

export type ParsedDimension =
  | { kind: "builtin"; name: BuiltinDimension }
  | { kind: "prop" | "user" | "org" | "cohort"; name: string }

export type DimensionParse =
  | { ok: true; dimension: Dimension; parsed: ParsedDimension }
  | { ok: false; error: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const BUILTINS: ReadonlySet<string> = new Set([...BUILTIN_DIMENSIONS, ...ENRICHMENT_DIMENSIONS])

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
