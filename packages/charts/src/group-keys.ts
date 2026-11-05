import type { MetricResult } from "@kansoku-ui/api"

/** Group keys routes add themselves, as opposed to dimensions a query grouped by. */
export const structuralKeys: ReadonlySet<string> = new Set([
  "step",
  "index",
  "measure",
  "status",
  "cohort",
  "offset",
  "from",
  "to",
  "variant",
  "experiment",
])

/** True for a key a route or a composition added, which is no dimension to filter or group by. */
export function isStructuralKey(key: string): boolean {
  return structuralKeys.has(key) || key.startsWith("@")
}

/** A key as a person reads it: the reserved `@` is an implementation detail. */
export function keyLabel(key: string): string {
  return key.startsWith("@") ? key.slice(1) : key
}

/** Every group key of a result, in first-seen order. */
export function groupKeysOf(result: MetricResult): string[] {
  const keys = new Set<string>()
  for (const { group } of result.points) {
    for (const key of Object.keys(group)) keys.add(key)
  }
  return [...keys]
}

/** The dimensions a query grouped by: the group keys minus the structural ones. */
export function dimensionsOf(result: MetricResult): string[] {
  return groupKeysOf(result).filter((key) => !isStructuralKey(key))
}
