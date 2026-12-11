import type { CalendarDate } from "@internationalized/date"
import type { FilterGroup, FilterTerm, UserDirectoryInput } from "@kansoku-ui/api"
import { MAX_RELAY_PAGE } from "@kansoku-ui/api"
import { z } from "zod"

import { type Period, type ResolvedPeriod, resolvePeriod } from "@/features/reports/search"

/**
 * kansoku's governed current person traits, in the order the page shows them. They are current
 * values ("latest set wins"), so they reclassify history.
 */
export const USER_TRAITS = [
  "plan",
  "role",
  "country",
  "signup_source",
  "initial_plan",
  "company_size",
] as const
export type UserTrait = (typeof USER_TRAITS)[number]

export const USER_TRAIT_LABELS: Record<UserTrait, string> = {
  plan: "Plan",
  role: "Role",
  country: "Country",
  signup_source: "Signup source",
  initial_plan: "Initial plan",
  company_size: "Company size",
}

/** `company_size` is a nonnegative integer; the rest are strings. */
export const NUMERIC_TRAITS: ReadonlySet<UserTrait> = new Set(["company_size"])

export const MAX_TRAIT_FILTERS = 8

/** One equality on a trait; `null` is "not set", kansoku's `unset`. */
export interface TraitFilter {
  trait: UserTrait
  value: string | number | null
}

export const USER_ORDERS = ["last_seen", "first_seen"] as const
export type UserOrder = (typeof USER_ORDERS)[number]

const pageSize = z.number().int().min(1).max(MAX_RELAY_PAGE).optional().catch(undefined)
const cursor = z.string().max(1024).optional().catch(undefined)

/**
 * The URL of `/users`. A malformed field is dropped rather than failing the page; the period's
 * validity is judged by `resolveUsersPeriod`. `traits` is compact text (`plan:pro,country:JP`),
 * parsed by `parseTraits`. `q`, `order`, `cohort`, `cohortOp` and the page fields are read by the
 * identified users table.
 */
export const usersSearchSchema = z.object({
  from: z.string().max(10).optional().catch(undefined),
  to: z.string().max(10).optional().catch(undefined),
  traits: z.string().max(4096).optional().catch(undefined),
  q: z.string().max(256).optional().catch(undefined),
  order: z.enum(USER_ORDERS).optional().catch(undefined),
  cohort: z.string().max(128).optional().catch(undefined),
  cohortOp: z.enum(["in", "not_in"]).optional().catch(undefined),
  /** A Meibo team's principal ID (ADR-17); only a server with a directory offers it. */
  team: z
    .string()
    .regex(/^[a-z]+_[0-9a-z]{1,64}$/)
    .optional()
    .catch(undefined),
  first: pageSize,
  after: cursor,
  last: pageSize,
  before: cursor,
})
export type UsersSearch = z.infer<typeof usersSearchSchema>

const TRAIT_NAMES: ReadonlySet<string> = new Set(USER_TRAITS)

function isUserTrait(name: string): name is UserTrait {
  return TRAIT_NAMES.has(name)
}

/** Only `%` and `,` are escaped, so ordinary values read plainly in the address bar. */
function escapeValue(value: string): string {
  return value.replaceAll("%", "%25").replaceAll(",", "%2C")
}

function unescapeValue(text: string): string | null {
  try {
    return decodeURIComponent(text)
  } catch {
    return null
  }
}

const filterKey = (filter: TraitFilter) =>
  `${filter.trait}\u0000${filter.value === null ? "\u0000null" : String(filter.value)}`

/**
 * The trait equalities of `traits=plan:pro,country:JP,role`: a bare name is "not set". Unknown
 * traits, non-integer company sizes, duplicates and anything past the eighth are dropped.
 */
export function parseTraits(text: string | undefined): TraitFilter[] {
  if (!text) return []
  const filters: TraitFilter[] = []
  const seen = new Set<string>()
  for (const piece of text.split(",")) {
    if (filters.length >= MAX_TRAIT_FILTERS) break
    const colon = piece.indexOf(":")
    const name = colon === -1 ? piece : piece.slice(0, colon)
    if (!isUserTrait(name)) continue
    let value: string | number | null = null
    if (colon !== -1) {
      const raw = unescapeValue(piece.slice(colon + 1))
      if (raw === null || raw.length > 512) continue
      if (NUMERIC_TRAITS.has(name)) {
        if (!/^\d{1,12}$/.test(raw)) continue
        value = Number(raw)
      } else value = raw
    }
    const filter = { trait: name, value }
    const key = filterKey(filter)
    if (seen.has(key)) continue
    seen.add(key)
    filters.push(filter)
  }
  return filters
}

/** The inverse of `parseTraits`; `undefined` when there are none, so the URL drops the key. */
export function formatTraits(filters: readonly TraitFilter[]): string | undefined {
  if (filters.length === 0) return undefined
  return filters
    .map((filter) =>
      filter.value === null ? filter.trait : `${filter.trait}:${escapeValue(String(filter.value))}`,
    )
    .join(",")
}

/** The trait value as kansoku returns it in a group key, where every value is text. */
export function traitValueOf(trait: UserTrait, groupValue: string | null): string | number | null {
  if (groupValue === null) return null
  if (NUMERIC_TRAITS.has(trait) && /^\d{1,12}$/.test(groupValue)) return Number(groupValue)
  return groupValue
}

export function sameTraitFilter(left: TraitFilter, right: TraitFilter): boolean {
  return filterKey(left) === filterKey(right)
}

/** Adds the equality, or removes it when it is already applied. */
export function toggleTrait(filters: readonly TraitFilter[], filter: TraitFilter): TraitFilter[] {
  if (filters.some((candidate) => sameTraitFilter(candidate, filter))) {
    return filters.filter((candidate) => !sameTraitFilter(candidate, filter))
  }
  return filters.length >= MAX_TRAIT_FILTERS ? [...filters] : [...filters, filter]
}

function termOf(filter: TraitFilter): FilterTerm {
  const dimension = `user:${filter.trait}`
  return filter.value === null
    ? { dimension, op: "unset" }
    : { dimension, op: "eq", value: filter.value }
}

/**
 * kansoku's filter groups for the equalities: values of one trait are alternatives (OR within a
 * group), different traits must all hold (AND across groups). `except` leaves one trait out, so a
 * trait's own breakdown still shows all its values.
 */
export function toFilterGroups(filters: readonly TraitFilter[], except?: UserTrait): FilterGroup[] {
  const groups: FilterGroup[] = []
  for (const trait of USER_TRAITS) {
    if (trait === except) continue
    const terms = filters.filter((filter) => filter.trait === trait).map(termOf)
    if (terms.length > 0) groups.push({ terms })
  }
  return groups
}

/** "Not set" for a user without the trait, the value itself otherwise. */
export function traitValueLabel(value: string | number | null): string {
  if (value === null) return "Not set"
  const text = String(value)
  return text === "" ? "(empty)" : text
}

/** `Plan: pro`. */
export function traitFilterLabel(filter: TraitFilter): string {
  return `${USER_TRAIT_LABELS[filter.trait]}: ${traitValueLabel(filter.value)}`
}

/** The page's period: complete UTC days, the last thirty by default, as the Reports page reads it. */
export function resolveUsersPeriod(search: UsersSearch, today: CalendarDate): ResolvedPeriod {
  return resolvePeriod(search, today, "closed-days")
}

/** A change to what the table selects starts it again from its first page. */
export function withoutPage(search: UsersSearch): UsersSearch {
  const { first: _first, after: _after, last: _last, before: _before, ...rest } = search
  return rest
}

/**
 * kansoku's `/users` accepts one term per trait and no OR, so several values of a trait become one
 * `in` term. "Not set" together with values of the same trait has no single-term form: the trait
 * is returned in `unsupported` and the table says so rather than dropping a filter.
 */
export function toDirectoryTerms(filters: readonly TraitFilter[]): {
  terms: FilterTerm[]
  unsupported: UserTrait[]
} {
  const terms: FilterTerm[] = []
  const unsupported: UserTrait[] = []
  for (const trait of USER_TRAITS) {
    const chosen = filters.filter((filter) => filter.trait === trait)
    if (chosen.length === 0) continue
    const values = chosen.flatMap((filter) => (filter.value === null ? [] : [filter.value]))
    const dimension = `user:${trait}`
    const [only] = values
    if (values.length === 0) terms.push({ dimension, op: "unset" })
    else if (values.length < chosen.length) unsupported.push(trait)
    else if (values.length === 1 && only !== undefined)
      terms.push({ dimension, op: "eq", value: only })
    else terms.push({ dimension, op: "in", value: values })
  }
  return { terms, unsupported }
}

export const DIRECTORY_PAGE_SIZE = 50

/** The directory's selection for kansoku: users active in the period, under every page filter. */
export function directoryInputOf(
  search: UsersSearch,
  period: Period,
  traits: readonly TraitFilter[],
): { input: UserDirectoryInput; unsupported: UserTrait[] } {
  const { terms, unsupported } = toDirectoryTerms(traits)
  const q = search.q?.trim()
  const input: UserDirectoryInput = {
    from: period.from.toString(),
    to: period.to.toString(),
    order: search.order ?? "last_seen",
    ...(q ? { search: q } : {}),
    ...(terms.length > 0 ? { traits: terms } : {}),
    ...(search.cohort
      ? { cohort: { id: search.cohort, op: search.cohortOp === "not_in" ? "neq" : "eq" } }
      : {}),
  }
  return { input, unsupported }
}

/** Whether anything narrows the directory beyond its period. */
export function hasDirectoryFilters(search: UsersSearch, traits: readonly TraitFilter[]): boolean {
  return (
    traits.length > 0 || Boolean(search.q?.trim()) || Boolean(search.cohort) || Boolean(search.team)
  )
}
