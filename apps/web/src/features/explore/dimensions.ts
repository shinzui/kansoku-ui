import {
  BUILTIN_DIMENSIONS,
  type Cohort,
  ENRICHMENT_DIMENSIONS,
  type MetricQuery,
  type SchemaCatalog,
  SESSION_ATTRIBUTES,
} from "@kansoku-ui/api"

import type { Namespace } from "./routes"

export type DimensionType = "string" | "number" | "boolean"

export const USER_TRAITS: readonly { name: string; type: DimensionType }[] = [
  { name: "plan", type: "string" },
  { name: "signup_source", type: "string" },
  { name: "initial_plan", type: "string" },
  { name: "country", type: "string" },
  { name: "role", type: "string" },
  { name: "company_size", type: "number" },
]

export const ORG_TRAITS: readonly { name: string; type: DimensionType }[] = [
  { name: "plan", type: "string" },
  { name: "industry", type: "string" },
  { name: "country", type: "string" },
  { name: "seats", type: "number" },
]

/**
 * The events a query's `prop:` dimensions must be declared across. On `/metrics/events`, kansoku
 * needs a positive event-name filter to establish that scope; only a group entirely of positive
 * event-name terms narrows it.
 */
export function selectedEventsOf(
  query: Pick<MetricQuery, "filters"> & { route: string },
  implied: readonly string[] | undefined,
): readonly string[] {
  if (implied) return implied
  const events: string[] = []
  for (const group of query.filters) {
    const allEventNames = group.terms.every(
      (term) => term.dimension === "event_name" && (term.op === "eq" || term.op === "in"),
    )
    if (!allEventNames) continue
    for (const term of group.terms) {
      const values = Array.isArray(term.value) ? term.value : [term.value]
      for (const value of values) {
        if (typeof value === "string") events.push(value)
      }
    }
  }
  return [...new Set(events)]
}

/**
 * Properties declared with one compatible scalar type across every selected event, in every
 * version where they appear. A version that lacks a property reads as missing values, which is
 * fine; a type disagreement does not establish a dimension.
 */
export function scopedProperties(
  catalog: SchemaCatalog | undefined,
  events: readonly string[],
): { name: string; type: DimensionType }[] {
  if (!catalog || events.length === 0) return []
  let scoped: Map<string, DimensionType | null> | undefined
  for (const event of events) {
    const types = new Map<string, DimensionType | null>()
    for (const version of catalog.events[event]?.versions ?? []) {
      for (const property of version.properties) {
        const type = property.type === "number" || property.type === "string" ? property.type : null
        const seen = types.get(property.name)
        types.set(property.name, seen === undefined || seen === type ? type : null)
      }
    }
    if (scoped === undefined) {
      scoped = types
    } else {
      const previous: Map<string, DimensionType | null> = scoped
      scoped = new Map(
        [...types].flatMap(([name, type]): [string, DimensionType | null][] => {
          if (!previous.has(name)) return []
          return [[name, previous.get(name) === type ? type : null]]
        }),
      )
    }
  }
  return [...(scoped ?? [])].flatMap(([name, type]) => (type ? [{ name, type }] : []))
}

export interface DimensionOption {
  id: string
  label: string
  namespace: Namespace
  type: DimensionType
}

const NAMESPACE_LABELS: Record<Namespace, string> = {
  builtin: "Built-in",
  prop: "Event property",
  user: "User trait",
  org: "Organization trait",
  cohort: "Cohort",
  session: "Visit (first page)",
}

export const namespaceLabel = (namespace: Namespace) => NAMESPACE_LABELS[namespace]

/** Every dimension a picker offers, by namespace. `forFilter` makes cohorts the bare dimension. */
export function dimensionOptions(args: {
  namespaces: readonly Namespace[]
  properties: readonly { name: string; type: DimensionType }[]
  cohorts: readonly Cohort[]
}): DimensionOption[] {
  const allowed = new Set(args.namespaces)
  const options: DimensionOption[] = []
  if (allowed.has("builtin")) {
    for (const id of [...BUILTIN_DIMENSIONS, ...ENRICHMENT_DIMENSIONS]) {
      options.push({ id, label: id, namespace: "builtin", type: "string" })
    }
  }
  if (allowed.has("prop")) {
    for (const { name, type } of args.properties) {
      options.push({ id: `prop:${name}`, label: `prop:${name}`, namespace: "prop", type })
    }
  }
  if (allowed.has("user")) {
    for (const { name, type } of USER_TRAITS) {
      options.push({ id: `user:${name}`, label: `user:${name}`, namespace: "user", type })
    }
  }
  if (allowed.has("org")) {
    for (const { name, type } of ORG_TRAITS) {
      options.push({ id: `org:${name}`, label: `org:${name}`, namespace: "org", type })
    }
  }
  if (allowed.has("session")) {
    for (const attribute of SESSION_ATTRIBUTES) {
      options.push({
        id: `session:${attribute}`,
        label: sessionDimensionLabel(attribute),
        namespace: "session",
        type: attribute === "is_bot" ? "boolean" : "string",
      })
    }
  }
  if (allowed.has("cohort")) {
    for (const cohort of args.cohorts) {
      options.push({
        id: `cohort:${cohort.id}`,
        label: cohort.definition.name,
        namespace: "cohort",
        type: "string",
      })
    }
  }
  return options
}

export const NAMESPACE_ORDER: readonly Namespace[] = [
  "builtin",
  "session",
  "prop",
  "user",
  "org",
  "cohort",
]

/** `channel (first page)`: the attribute of the visit, from its first page view. */
export function sessionDimensionLabel(attribute: string): string {
  return `${attribute} (first page)`
}

export function dimensionTypeOf(
  dimension: string,
  properties: readonly { name: string; type: DimensionType }[],
): DimensionType {
  if (dimension === "is_bot" || dimension === "session:is_bot") return "boolean"
  if (dimension.startsWith("prop:")) {
    const name = dimension.slice("prop:".length)
    return properties.find((property) => property.name === name)?.type ?? "string"
  }
  if (dimension === "user:company_size" || dimension === "org:seats") return "number"
  return "string"
}
