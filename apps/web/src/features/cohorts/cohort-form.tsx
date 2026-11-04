import type { Cohort, FilterGroup } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { Dialog, DialogHeader, DialogTitle } from "@kansoku-ui/ui/components/dialog"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { useNavigate } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"
import { useState } from "react"

import { ChoiceToggle, Section } from "@/features/analyses/controls"
import { FilterEditor } from "@/features/explore"
import { useConnection } from "@/lib/connection"
import { FieldError, type FormIssues, issuesOf, useAppForm } from "@/lib/form"
import { links } from "@/lib/links"
import { useCreateCohort, useUpdateCohort } from "@/lib/queries"

import {
  type CohortFormValue,
  cohortFormSchema,
  type ConditionValue,
  emptyCondition,
  fromWireDefinition,
  MAX_CONDITIONS,
  toWireDefinition,
} from "./cohort-schemas"
import { ConditionEditor } from "./condition-editor"

const TRAIT_NAMESPACES = ["user"] as const

const EMPTY: CohortFormValue = { name: "", kind: "behavioural", conditions: [], traits: [] }

function conditionErrors(issues: FormIssues, index: number) {
  const errorsOf = (field: keyof ConditionValue) => issues[`conditions.${index}.${field}`] ?? []
  return {
    event: errorsOf("event"),
    withinDays: errorsOf("withinDays"),
    atLeast: errorsOf("atLeast"),
    atMost: errorsOf("atMost"),
  }
}

function CohortForm({ cohort, onDone }: { cohort?: Cohort | undefined; onDone: () => void }) {
  const { active } = useConnection()
  const navigate = useNavigate()
  const create = useCreateCohort(active.id)
  const replace = useUpdateCohort(active.id)
  const [problem, setProblem] = useState<unknown>(null)
  const [issues, setIssues] = useState<FormIssues>({})
  const form = useAppForm({
    defaultValues: cohort ? fromWireDefinition(cohort.definition) : EMPTY,
    onSubmit: async ({ value }) => {
      setProblem(null)
      const found = issuesOf(cohortFormSchema, value)
      setIssues(found)
      if (Object.keys(found).length > 0) return
      try {
        const definition = toWireDefinition(value)
        const saved = cohort
          ? await replace.mutateAsync({ id: cohort.id, definition })
          : await create.mutateAsync(definition)
        toast(`Saved ${saved.definition.name}`)
        onDone()
        void navigate(links.cohort(saved.id))
      } catch (error) {
        setProblem(error)
      }
    },
  })
  return (
    <form
      className="flex max-h-[75vh] flex-col gap-3 overflow-auto pr-1"
      data-testid="cohort-form"
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        void form.handleSubmit()
      }}
    >
      <form.AppField name="name">
        {(field) => <field.TextField label="Name" errors={issues.name ?? []} />}
      </form.AppField>
      <form.Field name="kind">
        {(field) => (
          <fieldset disabled={Boolean(cohort)} className="contents">
            <ChoiceToggle
              label="Kind"
              value={field.state.value}
              options={[
                { id: "behavioural", label: "Behavioural" },
                { id: "static", label: "Static" },
              ]}
              onChange={(kind) => {
                // The kind is immutable once saved.
                if (!cohort) field.handleChange(kind)
              }}
            />
            {cohort ? (
              <p className="text-xs text-muted-foreground">A cohort&apos;s kind cannot change.</p>
            ) : null}
          </fieldset>
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.values.kind}>
        {(kind) =>
          kind === "static" ? (
            <p className="text-sm text-muted-foreground">
              A static cohort is an uploaded list; add its members on the next page.
            </p>
          ) : (
            <>
              <form.Field name="conditions" mode="array">
                {(field) => (
                  <Section label="Conditions">
                    {field.state.value.map((condition, index) => (
                      <ConditionEditor
                        // Conditions have no identity of their own.
                        // oxlint-disable-next-line react/no-array-index-key
                        key={index}
                        index={index}
                        value={condition}
                        errors={conditionErrors(issues, index)}
                        onChange={(next) => field.replaceValue(index, next)}
                        onRemove={() => field.removeValue(index)}
                      />
                    ))}
                    <FieldError errors={issues.conditions ?? []} />
                    <Button
                      size="xs"
                      variant="outline"
                      className="self-start"
                      isDisabled={field.state.value.length >= MAX_CONDITIONS}
                      onPress={() => field.pushValue(emptyCondition())}
                    >
                      <PlusIcon /> Add condition
                    </Button>
                  </Section>
                )}
              </form.Field>
              <form.Field name="traits">
                {(field) => (
                  <Section label="User traits">
                    <FilterEditor
                      value={field.state.value as FilterGroup[]}
                      selectedEvents={[]}
                      allowedNamespaces={TRAIT_NAMESPACES}
                      onChange={(traits) => field.handleChange(traits)}
                    />
                  </Section>
                )}
              </form.Field>
            </>
          )
        }
      </form.Subscribe>
      {problem ? <ErrorState error={problem} /> : null}
      <form.AppForm>
        <form.SubmitButton label={cohort ? "Save cohort" : "Create cohort"} />
      </form.AppForm>
    </form>
  )
}

/** Creating and editing share one form, in a dialog over the page that opened it. */
export function CohortFormDialog({
  cohort,
  isOpen,
  onOpenChange,
}: {
  cohort?: Cohort | undefined
  isOpen: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} className="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>{cohort ? `Edit ${cohort.definition.name}` : "New cohort"}</DialogTitle>
      </DialogHeader>
      {isOpen ? <CohortForm cohort={cohort} onDone={() => onOpenChange(false)} /> : null}
    </Dialog>
  )
}
