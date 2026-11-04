import type { EventVersions, SchemaCatalog } from "@kansoku-ui/api"

export type PropertyStatus = "usable" | "incompatible" | "non-scalar"

const SCALAR_TYPES: ReadonlySet<string> = new Set(["string", "number", "boolean"])

/**
 * Whether each of an event's properties can be a `prop:` dimension: a compatible scalar declaration
 * across every version. A version that lacks the property reads as missing values, which is fine.
 */
export function propertyDimensionStatus(event: EventVersions): Record<string, PropertyStatus> {
  const types = new Map<string, Set<string>>()
  for (const version of event.versions) {
    for (const property of version.properties) {
      const seen = types.get(property.name) ?? new Set<string>()
      seen.add(property.type)
      types.set(property.name, seen)
    }
  }
  return Object.fromEntries(
    [...types].map(([name, seen]): [string, PropertyStatus] => {
      if (seen.size > 1) return [name, "incompatible"]
      const [type] = seen
      return [name, type && SCALAR_TYPES.has(type) ? "usable" : "non-scalar"]
    }),
  )
}

export const STATUS_REASON: Record<PropertyStatus, string> = {
  usable: "Declared with one scalar type across every version.",
  incompatible: "Declared with different types across versions, so it cannot be a dimension.",
  "non-scalar": "Arrays, objects, and untyped values cannot be dimensions.",
}

/** Every event's properties usable as dimensions. */
export function allPropertyDimensions(catalog: SchemaCatalog): Record<string, string[]> {
  return Object.fromEntries(
    Object.entries(catalog.events).map(([name, event]) => [
      name,
      Object.entries(propertyDimensionStatus(event))
        .filter(([, status]) => status === "usable")
        .map(([property]) => property),
    ]),
  )
}

export interface CatalogRow {
  name: string
  latestVersion: number
  versions: number
  properties: number
  note: string
  propertyNames: string[]
}

export function catalogRows(catalog: SchemaCatalog): CatalogRow[] {
  return Object.entries(catalog.events)
    .map(([name, event]) => {
      const latest = event.versions.at(-1)
      return {
        name,
        latestVersion: latest?.version ?? 0,
        versions: event.versions.length,
        properties: latest?.properties.length ?? 0,
        note: latest?.note ?? "",
        propertyNames: event.versions.flatMap((version) =>
          version.properties.map((property) => property.name),
        ),
      }
    })
    .toSorted((left, right) => left.name.localeCompare(right.name))
}
