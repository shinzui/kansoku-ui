import { toSearch, todayUtc } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@kansoku-ui/ui/components/alert-dialog"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useMemo, useState } from "react"

import { createDefaultMetricState, DateRangeControl, queryOfState } from "@/features/explore"
import { useConnection } from "@/lib/connection"
import { formatRelativeTime } from "@/lib/format"
import { links } from "@/lib/links"
import { cohortQuery, definitionsQuery, useDeleteCohort } from "@/lib/queries"
import { openTab } from "@/shell/tabs/store"

import { CohortFormDialog } from "./cohort-form"
import { CohortProfile } from "./cohort-profile"
import { describeCondition, fromWireDefinition } from "./cohort-schemas"
import { MembersPreview } from "./members-preview"
import { defaultCohortRange } from "./range"
import { StaticMembersEditor } from "./static-members-editor"
import { RefreshTeamCohort } from "./team-cohort"

/** Saved definitions whose filters name this cohort; a deletion breaks them. */
export function useDependentDefinitions(cohortId: string) {
  const { active } = useConnection()
  const { data } = useQuery(definitionsQuery(active.id, { first: 100 }))
  return useMemo(() => {
    const names = (data?.edges ?? [])
      .filter((edge) => JSON.stringify(edge.node.definition).includes(cohortId))
      .map((edge) => edge.node.definition.name)
    return { names, more: data?.pageInfo.hasNextPage === true }
  }, [data, cohortId])
}

function DeleteCohort({ id, name }: { id: string; name: string }) {
  const { active } = useConnection()
  const navigate = useNavigate()
  const remove = useDeleteCohort(active.id)
  const [isOpen, setOpen] = useState(false)
  const { names, more } = useDependentDefinitions(id)
  return (
    <>
      <Button size="sm" variant="destructive" onPress={() => setOpen(true)}>
        Delete
      </Button>
      <AlertDialog isOpen={isOpen} onOpenChange={setOpen}>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Metric queries and saved definitions that reference this cohort will fail with
            cohort_not_found.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {names.length > 0 ? (
          <ul className="flex flex-col gap-1 text-sm" data-testid="dependent-definitions">
            {names.map((definition) => (
              <li key={definition}>{definition}</li>
            ))}
            {more ? <li>and more</li> : null}
          </ul>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant="destructive"
            isDisabled={remove.isPending}
            onPress={() =>
              void remove.mutateAsync(id).then(() => {
                toast(`Deleted ${name}`)
                setOpen(false)
                void navigate(links.cohorts())
              })
            }
          >
            Delete cohort
          </Button>
        </AlertDialogFooter>
      </AlertDialog>
    </>
  )
}

export function CohortDefinitionSummary({
  definition,
}: {
  definition: Parameters<typeof fromWireDefinition>[0]
}) {
  const value = fromWireDefinition(definition)
  return (
    <ul className="flex flex-col gap-1 text-sm" data-testid="cohort-summary">
      {value.conditions.map((condition) => (
        <li key={describeCondition(condition)}>{describeCondition(condition)}</li>
      ))}
      {value.traits.map((group) =>
        group.terms.map((term) => (
          <li key={JSON.stringify(term)}>
            {term.dimension} {term.op} {String(term.value ?? "")}
          </li>
        )),
      )}
      {value.kind === "static" ? <li>An uploaded list of user IDs</li> : null}
    </ul>
  )
}

export function CohortDetail({ id }: { id: string }) {
  const { active } = useConnection()
  const navigate = useNavigate()
  const { data: cohort, error, isPending } = useQuery(cohortQuery(active.id, id))
  const [editing, setEditing] = useState(false)
  const [range, setRange] = useState(defaultCohortRange)
  if (isPending) return <Skeleton className="m-4 h-40" />
  if (error || !cohort) {
    return (
      <div className="flex flex-col items-start gap-2 p-4">
        <h1 className="text-lg font-semibold">Cohort</h1>
        <ErrorState error={error} />
        <Link {...links.cohorts()} className="text-sm underline underline-offset-2">
          Back to cohorts
        </Link>
      </div>
    )
  }
  const { name, kind } = cohort.definition
  const useInExplorer = () => {
    const state = {
      ...createDefaultMetricState(),
      filters: [{ terms: [{ dimension: "cohort", op: "eq" as const, value: id }] }],
    }
    const tab = openTab("metric", toSearch(queryOfState(state)), name)
    void navigate(links.explore(tab))
  }
  const compareInExplorer = () => {
    const state = {
      ...toSearch(queryOfState(createDefaultMetricState())),
      compose: { by: "cohorts" as const, ids: [id], everyone: true },
    }
    const tab = openTab("metric", state, name)
    void navigate(links.explore(tab))
  }
  return (
    <div className="flex flex-col gap-6 p-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex flex-col gap-1">
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            {name} <Badge variant="secondary">{kind}</Badge>
          </h1>
          <p className="text-xs text-muted-foreground">
            Updated {formatRelativeTime(new Date(cohort.updatedAt))} · valid as of{" "}
            {todayUtc().toString()}
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onPress={useInExplorer}>
            Use in explorer
          </Button>
          <Button size="sm" variant="outline" onPress={compareInExplorer}>
            Compare in explorer
          </Button>
          <RefreshTeamCohort cohort={cohort} />
          <Button size="sm" variant="outline" onPress={() => setEditing(true)}>
            Edit
          </Button>
          <DeleteCohort id={id} name={name} />
        </div>
      </header>
      <CohortDefinitionSummary definition={cohort.definition} />
      <div className="max-w-sm" data-testid="cohort-range">
        <DateRangeControl
          route="funnel"
          value={range}
          onChange={({ from, to }) => setRange({ from, to })}
        />
      </div>
      <CohortProfile id={id} range={range} />
      {kind === "static" ? <StaticMembersEditor id={id} /> : null}
      <MembersPreview id={id} range={range} />
      <CohortFormDialog cohort={cohort} isOpen={editing} onOpenChange={setEditing} />
    </div>
  )
}
