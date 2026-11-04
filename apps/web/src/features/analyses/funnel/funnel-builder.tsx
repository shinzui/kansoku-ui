import { MAX_FUNNEL_EXCLUSIONS, MAX_FUNNEL_STEPS } from "@kansoku-ui/api"
import type { GroupBy } from "@kansoku-ui/api"

import { DimensionPicker, FilterEditor, NO_DIMENSION, SimpleSelect } from "@/features/explore"

import { ChoiceToggle, EventList, Section, WindowField } from "../controls"

export interface FunnelFields {
  steps: string[]
  exclude?: string[] | undefined
  window?: number | undefined
  mode?: "sequential" | "strict" | "any_order" | undefined
  counting?: "uniques" | "totals" | undefined
  measure?: "count" | "time_to_convert" | undefined
  attribution?: string | undefined
  groupBy?: string[] | undefined
}

const MODE_OPTIONS = [
  {
    id: "sequential" as const,
    label: "Sequential",
    description: "Steps in order; other events in between are ignored.",
  },
  {
    id: "strict" as const,
    label: "Strict",
    description: "Steps must be adjacent: any other event interrupts the chain.",
  },
  {
    id: "any_order" as const,
    label: "Any order",
    description: "One window opens at the first matching event; reach counts distinct steps.",
  },
]

/** The controls a funnel and an experiment funnel share. */
export function FunnelOptions({
  value,
  onChange,
}: {
  value: FunnelFields
  onChange: (fields: Partial<FunnelFields>) => void
}) {
  const steps = value.steps
  const groupedByProperty = (value.groupBy ?? []).some((name) => name.startsWith("prop:"))
  return (
    <>
      <EventList
        label="Steps"
        itemLabel="step"
        ordered
        values={steps}
        maximum={MAX_FUNNEL_STEPS}
        onChange={(next) => onChange({ steps: next })}
      />
      <p className="text-xs text-muted-foreground">The same event may appear twice.</p>
      <EventList
        label="Exclusions"
        itemLabel="exclusion"
        values={value.exclude ?? []}
        maximum={MAX_FUNNEL_EXCLUSIONS}
        blocked={steps}
        onChange={(next) => onChange({ exclude: next.length > 0 ? next : undefined })}
      />
      <WindowField value={value.window} onChange={(window) => onChange({ window })} />
      <ChoiceToggle
        label="Mode"
        description
        value={value.mode ?? "sequential"}
        options={MODE_OPTIONS}
        onChange={(mode) => onChange({ mode })}
      />
      <ChoiceToggle
        label="Counting"
        value={value.counting ?? "uniques"}
        options={[
          { id: "uniques", label: "Unique users" },
          { id: "totals", label: "Total attempts" },
        ]}
        onChange={(counting) => onChange({ counting })}
      />
      <ChoiceToggle
        label="Measure"
        value={value.measure ?? "count"}
        options={[
          { id: "count", label: "Count" },
          { id: "time_to_convert", label: "Time to convert" },
        ]}
        onChange={(measure) => onChange({ measure })}
      />
      {groupedByProperty ? (
        <Section label="Attribution">
          <SimpleSelect
            label="Attribution"
            value={value.attribution ?? "first_touch"}
            options={[
              { id: "first_touch", label: "First touch" },
              { id: "last_touch", label: "Last touch" },
              ...steps.map((_, index) => ({
                id: `step:${index + 1}`,
                label: `Step ${index + 1}`,
              })),
            ]}
            onChange={(attribution) => onChange({ attribution })}
          />
        </Section>
      ) : null}
    </>
  )
}

/** One or two grouping dimensions, shared by every behavioural builder that groups. */
export function GroupByFields({
  value,
  onChange,
  selectedEvents,
  allowedNamespaces,
}: {
  value: readonly string[] | undefined
  onChange: (groupBy: GroupBy | undefined) => void
  selectedEvents: readonly string[]
  allowedNamespaces?: Parameters<typeof DimensionPicker>[0]["allowedNamespaces"]
}) {
  const [first, second] = value ?? []
  const set = (next: (string | null | undefined)[]) => {
    const names = next.filter((name): name is string => Boolean(name))
    onChange(names.length > 0 ? (names as unknown as GroupBy) : undefined)
  }
  return (
    <Section label="Group by">
      <DimensionPicker
        label="Group by"
        allowNone
        value={first ?? NO_DIMENSION}
        selectedEvents={selectedEvents}
        {...(allowedNamespaces ? { allowedNamespaces } : {})}
        onChange={(dimension) => set([dimension, dimension ? second : undefined])}
      />
      {first ? (
        <DimensionPicker
          label="Then by"
          allowNone
          value={second ?? NO_DIMENSION}
          selectedEvents={selectedEvents}
          exclude={[first]}
          {...(allowedNamespaces ? { allowedNamespaces } : {})}
          onChange={(dimension) => set([first, dimension])}
        />
      ) : null}
    </Section>
  )
}

export { FilterEditor }
