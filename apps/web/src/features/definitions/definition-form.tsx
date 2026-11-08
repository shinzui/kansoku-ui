import { percentileLabel, QUANTILE_PRESETS } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Input } from "@kansoku-ui/ui/components/input"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useId, useMemo, useState } from "react"

import { ChoiceToggle, Section } from "@/features/analyses/controls"
import { GroupByFields } from "@/features/analyses/funnel/funnel-builder"
import { EventPicker, FilterEditor, scopedProperties, SimpleSelect } from "@/features/explore"
import { useConnection } from "@/lib/connection"
import { FieldError, type FormIssues, issuesOf, useAppForm } from "@/lib/form"
import { links } from "@/lib/links"
import { schemaCatalogQuery, useCreateDefinition, useUpdateDefinition } from "@/lib/queries"

import {
  type ComponentValue,
  type DefinitionFormValue,
  definitionFormSchema,
  emptyDefinition,
  type SimpleAggregation,
  toWireDefinition,
} from "./definition-schemas"

const AGGREGATIONS: readonly { id: SimpleAggregation; label: string }[] = [
  { id: "count", label: "Count" },
  { id: "unique_count", label: "Unique count" },
  { id: "sum", label: "Sum" },
  { id: "average", label: "Average" },
  { id: "percentile", label: "Percentile" },
]

/** kansoku rejects a percentile on either side of a ratio, so those sides never offer one. */
const RATIO_AGGREGATIONS = AGGREGATIONS.filter((option) => option.id !== "percentile")

/** The presets, plus a stored quantile that is not one, so it stays selected. */
function quantileOptions(current: number) {
  const quantiles = QUANTILE_PRESETS.includes(current)
    ? QUANTILE_PRESETS
    : [...QUANTILE_PRESETS, current].toSorted((left, right) => left - right)
  return quantiles.map((quantile) => ({ id: String(quantile), label: percentileLabel(quantile) }))
}

/** The numeric properties every selected event declares, with free text for the rest. */
function PropertyField({
  label,
  value,
  events,
  onChange,
  errors,
}: {
  label: string
  value: string
  events: readonly string[]
  onChange: (value: string) => void
  errors: readonly unknown[]
}) {
  const { active } = useConnection()
  const { data: catalog } = useQuery(schemaCatalogQuery(active.id))
  const listId = useId()
  const numeric = useMemo(
    () => scopedProperties(catalog, events).filter((property) => property.type === "number"),
    [catalog, events],
  )
  const undeclared =
    value.length > 0 && events.length > 0 && !numeric.some((property) => property.name === value)
  return (
    <Section label={label}>
      <Input
        aria-label={label}
        className="h-8 text-xs"
        list={listId}
        value={value}
        onChange={(event) => onChange(event.target.value.trim())}
      />
      <datalist id={listId}>
        {numeric.map((property) => (
          <option key={property.name} value={property.name} />
        ))}
      </datalist>
      {undeclared ? (
        <p className="text-xs text-muted-foreground" data-testid="property-warning">
          Not declared as a number across every selected event.
        </p>
      ) : null}
      <FieldError errors={errors} />
    </Section>
  )
}

function ComponentEditor({
  prefix,
  label,
  value,
  onChange,
  errorsOf,
}: {
  prefix: string
  label: string
  value: ComponentValue
  onChange: (value: ComponentValue) => void
  errorsOf: (field: string) => readonly unknown[]
}) {
  const needsProperty =
    value.aggregation === "sum" ||
    value.aggregation === "average" ||
    value.aggregation === "percentile"
  return (
    <div className="flex flex-col gap-2" data-testid={`component-${prefix || "simple"}`}>
      <EventPicker
        label={`${label} events`.trim()}
        multiple
        allowCustom
        value={value.eventNames}
        onChange={(eventNames) => onChange({ ...value, eventNames })}
      />
      <FieldError errors={errorsOf("eventNames")} />
      <Section label={`${label} aggregation`.trim()}>
        <SimpleSelect
          label={`${label} aggregation`.trim()}
          value={value.aggregation}
          options={prefix ? RATIO_AGGREGATIONS : AGGREGATIONS}
          onChange={(aggregation) =>
            onChange({ ...value, aggregation: aggregation as SimpleAggregation })
          }
        />
      </Section>
      {needsProperty ? (
        <PropertyField
          label={`${label} property`.trim()}
          value={value.aggregationProperty}
          events={value.eventNames}
          errors={errorsOf("aggregationProperty")}
          onChange={(aggregationProperty) => onChange({ ...value, aggregationProperty })}
        />
      ) : null}
      {value.aggregation === "percentile" ? (
        <Section label={`${label} quantile`.trim()}>
          <SimpleSelect
            label={`${label} quantile`.trim()}
            testId="definition-quantile"
            value={String(value.quantile)}
            options={quantileOptions(value.quantile)}
            onChange={(quantile) => onChange({ ...value, quantile: Number(quantile) })}
          />
          <FieldError errors={errorsOf("quantile")} />
        </Section>
      ) : null}
      <Section label={`${label} filters`.trim()}>
        <FilterEditor
          value={value.filters}
          selectedEvents={value.eventNames}
          onChange={(filters) => onChange({ ...value, filters })}
        />
      </Section>
    </div>
  )
}

export function DefinitionForm({
  id,
  initial,
}: {
  /** Present when editing; a definition's kind is then fixed. */
  id?: string | undefined
  initial?: DefinitionFormValue | undefined
}) {
  const { active } = useConnection()
  const navigate = useNavigate()
  const create = useCreateDefinition(active.id)
  const replace = useUpdateDefinition(active.id)
  const [problem, setProblem] = useState<unknown>(null)
  const [issues, setIssues] = useState<FormIssues>({})
  const form = useAppForm({
    defaultValues: initial ?? emptyDefinition(),
    onSubmit: async ({ value }) => {
      setProblem(null)
      const found = issuesOf(definitionFormSchema, value)
      setIssues(found)
      if (Object.keys(found).length > 0) return
      try {
        const definition = toWireDefinition(value as DefinitionFormValue)
        const saved = id
          ? await replace.mutateAsync({ id, definition })
          : await create.mutateAsync(definition)
        toast(`Saved ${saved.definition.name}`)
        void navigate(links.definition(saved.id))
      } catch (error) {
        setProblem(error)
      }
    },
  })
  return (
    <form
      className="flex max-w-xl flex-col gap-4"
      data-testid="definition-form"
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="name">
        {(field) => <field.TextField label="Name" errors={issues.name ?? []} />}
      </form.AppField>
      <form.AppField name="description">
        {(field) => <field.TextAreaField label="Description" />}
      </form.AppField>
      <form.Subscribe selector={(state) => state}>
        {(state) => {
          const value = state.values as DefinitionFormValue
          const set = (patch: Partial<DefinitionFormValue>) => {
            for (const [key, next] of Object.entries(patch)) {
              form.setFieldValue(key as never, next as never)
            }
          }
          const errorsOf = (prefix: string) => (field: string) =>
            issues[prefix ? `${prefix}.${field}` : field] ?? []
          return (
            <>
              {id ? null : (
                <ChoiceToggle
                  label="Kind"
                  value={value.kind}
                  options={[
                    { id: "simple", label: "Simple" },
                    { id: "ratio", label: "Ratio" },
                  ]}
                  onChange={(kind) => set({ kind })}
                />
              )}
              {value.kind === "simple" ? (
                <>
                  <ComponentEditor
                    prefix=""
                    label=""
                    value={value}
                    errorsOf={errorsOf("")}
                    onChange={(component) => set(component)}
                  />
                  <GroupByFields
                    value={value.groupBy}
                    selectedEvents={value.eventNames}
                    onChange={(groupBy) => set({ groupBy: [...(groupBy ?? [])] })}
                  />
                  <Section label="Time grain">
                    <SimpleSelect
                      label="Default time grain"
                      value={value.timeGrain || "default"}
                      options={[
                        { id: "default", label: "Default (day)" },
                        { id: "hour", label: "Hour" },
                        { id: "day", label: "Day" },
                        { id: "week", label: "Week" },
                        { id: "month", label: "Month" },
                        { id: "none", label: "Whole range" },
                      ]}
                      onChange={(grain) =>
                        set({
                          timeGrain:
                            grain === "default" ? "" : (grain as DefinitionFormValue["timeGrain"]),
                        })
                      }
                    />
                  </Section>
                </>
              ) : (
                <>
                  <ComponentEditor
                    prefix="numerator"
                    label="Numerator"
                    value={value.numerator}
                    errorsOf={errorsOf("numerator")}
                    onChange={(numerator) => set({ numerator })}
                  />
                  <ComponentEditor
                    prefix="denominator"
                    label="Denominator"
                    value={value.denominator}
                    errorsOf={errorsOf("denominator")}
                    onChange={(denominator) => set({ denominator })}
                  />
                </>
              )}
            </>
          )
        }}
      </form.Subscribe>
      {problem ? <ErrorState error={problem} /> : null}
      <form.AppForm>
        <form.SubmitButton label={id ? "Save definition" : "Create definition"} />
      </form.AppForm>
    </form>
  )
}
