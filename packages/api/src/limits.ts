// kansoku's public bounds (docs/guides/query-metrics.md in mori://shinzui/kansoku).
export const MAX_RANGE_DAYS = 366
export const MAX_POINTS = 10_000
export const MAX_FILTER_GROUPS = 8
export const MAX_OR_TERMS = 8
export const MAX_IN_VALUES = 100
export const MAX_FILTER_STRING_BYTES = 1024
export const MAX_FILTER_JSON_BYTES = 16_384
export const MAX_FUNNEL_STEPS = 20
export const MAX_FUNNEL_EXCLUSIONS = 20
export const MAX_FUNNEL_WINDOW_SECONDS = 7_776_000
export const MAX_RETENTION_OFFSETS = 32
export const MAX_RETENTION_DAY = 365
export const MAX_PATH_STEPS = 10
export const MAX_PATH_TOP = 20
export const MAX_PATH_EVENTS = 100
export const MAX_CUSTOM_EVENTS = 100
/** Acquisition conversions (IR-5): 1..20 event names, each of this alphabet and length. */
export const MAX_CONVERSION_EVENTS = 20
export const CONVERSION_EVENT_NAME = /^[a-z0-9_.:-]{1,128}$/

/** `/metrics/sessions`' `containsEvent` (kansoku's IR-14): 1 to 20 any-of names, counted raw. */
export const MAX_CONTAINS_EVENTS = 20
export const MAX_STATIC_MEMBERS = 50_000
export const MAX_RELAY_PAGE = 100
export const DEFAULT_RELAY_PAGE = 20

/** `user_id`'s `in` list (kansoku's IR-18): 1 to 20 nonempty IDs, counted before deduplication. */
export const MAX_USER_ID_VALUES = 20
