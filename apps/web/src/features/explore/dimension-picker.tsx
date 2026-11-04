import { Button } from "@kansoku-ui/ui/components/button"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"

import { useConnection } from "@/lib/connection"
import { cohortsQuery, schemaCatalogQuery } from "@/lib/queries"
import { hasSheetKind, useRightSheet } from "@/shell/right-sheet"

import { dimensionOptions, NAMESPACE_ORDER, namespaceLabel, scopedProperties } from "./dimensions"
import type { Namespace } from "./routes"
import { SimpleSelect } from "./simple-select"

export const NO_DIMENSION = "__none__"

/** Opens the cohort's inspector, once a feature registers one. */
export function CohortInfo({ id }: { id: string }) {
  const { open } = useRightSheet()
  if (!hasSheetKind("cohort")) return null
  return (
    <Button
      size="xs"
      variant="ghost"
      className="self-start"
      onPress={() => open({ kind: "cohort", ref: id })}
    >
      About this cohort
    </Button>
  )
}

const EVERY_NAMESPACE: readonly Namespace[] = ["builtin", "prop", "user", "org", "cohort"]

/** The catalog and cohorts every dimension list is built from. */
export function useDimensionSources(selectedEvents: readonly string[]) {
  const { active } = useConnection()
  const catalog = useQuery(schemaCatalogQuery(active.id))
  const cohorts = useQuery(cohortsQuery(active.id, { first: 100 }))
  return useMemo(
    () => ({
      properties: scopedProperties(catalog.data, selectedEvents),
      cohorts: cohorts.data?.edges.map((edge) => edge.node) ?? [],
    }),
    [catalog.data, cohorts.data, selectedEvents],
  )
}

/**
 * One dimension, by namespace. An event property needs a scope: with no selected events the list
 * has none, and the empty note says how to establish one.
 */
export function DimensionPicker({
  value,
  onChange,
  selectedEvents,
  exclude,
  allowedNamespaces = EVERY_NAMESPACE,
  label = "Group by",
  allowNone = false,
}: {
  value: string | null
  onChange: (dimension: string | null) => void
  selectedEvents: readonly string[]
  exclude?: readonly string[]
  allowedNamespaces?: readonly Namespace[]
  label?: string
  allowNone?: boolean
}) {
  const { properties, cohorts } = useDimensionSources(selectedEvents)
  const options = useMemo(() => {
    const all = dimensionOptions({ namespaces: allowedNamespaces, properties, cohorts }).filter(
      (option) => !exclude?.includes(option.id),
    )
    const ordered = NAMESPACE_ORDER.flatMap((namespace) =>
      all
        .filter((option) => option.namespace === namespace)
        .map((option) => ({
          id: option.id,
          label: option.label,
          group: namespaceLabel(namespace),
        })),
    )
    return allowNone
      ? [{ id: NO_DIMENSION, label: "None", group: "Grouping" }, ...ordered]
      : ordered
  }, [allowedNamespaces, properties, cohorts, exclude, allowNone])
  const propertiesAllowed = allowedNamespaces.includes("prop")
  const cohortId = value?.startsWith("cohort:") ? value.slice("cohort:".length) : null
  return (
    <div className="flex flex-col gap-1">
      <SimpleSelect
        label={label}
        value={value ?? (allowNone ? NO_DIMENSION : null)}
        options={options}
        placeholder="Choose a dimension"
        onChange={(id) => onChange(id === NO_DIMENSION ? null : id)}
      />
      {cohortId ? <CohortInfo id={cohortId} /> : null}
      {propertiesAllowed && selectedEvents.length === 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="property-scope-note">
          Event properties appear once an event_name filter selects the events.
        </p>
      ) : null}
    </div>
  )
}
