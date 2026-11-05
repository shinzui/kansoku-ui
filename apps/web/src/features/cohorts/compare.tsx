import type { MetricQuery } from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import { Input } from "@kansoku-ui/ui/components/input"
import { Switch } from "@kansoku-ui/ui/components/switch"
import { useQuery } from "@tanstack/react-query"
import { XIcon } from "lucide-react"
import { useMemo, useState } from "react"

import type { Compose, MetricTabState } from "@/features/explore"
import { useConnection } from "@/lib/connection"
import { cohortsQuery } from "@/lib/queries"

import { withCohort } from "./cohort-queries"

export const EVERYONE_ID = "everyone"
export const UNKNOWN_COHORT = "Unknown cohort"
const MAX_COHORTS = 6
const SEARCHABLE_FROM = 8
const PAGE = { first: 100 }

/** Names ids for the legend. Asks for nothing unless this tab is comparing cohorts. */
export function useCohortLabels(
  compose: Compose | undefined,
): Readonly<Record<string, string>> | null {
  const { active } = useConnection()
  const comparing = compose?.by === "cohorts"
  const { data, isPending } = useQuery({ ...cohortsQuery(active.id, PAGE), enabled: comparing })
  const labels = useMemo(
    () =>
      Object.fromEntries(
        (data?.edges ?? []).map((edge) => [edge.node.id, edge.node.definition.name]),
      ),
    [data],
  )
  return comparing && isPending ? null : labels
}

/** Everyone first, then one part per cohort, in the order they were chosen. */
export function resolveCohortParts({
  compose,
  query,
  labels,
}: {
  compose: Compose
  query: MetricQuery
  labels: Readonly<Record<string, string>>
}) {
  if (compose.by !== "cohorts") return []
  return [
    ...(compose.everyone === false ? [] : [{ id: EVERYONE_ID, label: "Everyone", query }]),
    ...compose.ids.map((id) => ({
      id,
      label: labels[id] ?? UNKNOWN_COHORT,
      query: withCohort(query, id),
    })),
  ]
}

function withIds(state: MetricTabState, ids: readonly string[], everyone: boolean | undefined) {
  const { compose: _previous, ...rest } = state
  if (ids.length === 0) return rest as MetricTabState
  return {
    ...rest,
    compose: {
      by: "cohorts",
      ids: [...ids],
      ...(everyone === false ? { everyone: false } : {}),
    },
  } as MetricTabState
}

/** Chooses the cohorts. Every cohort multiplies the series, so two groupings are too many. */
export function CohortCompareControl({
  state,
  onChange,
}: {
  state: MetricTabState
  query: MetricQuery
  onChange: (state: MetricTabState) => void
}) {
  const { active } = useConnection()
  const { data, isPending } = useQuery(cohortsQuery(active.id, PAGE))
  const [search, setSearch] = useState("")
  const compose = state.compose?.by === "cohorts" ? state.compose : undefined
  const chosen = compose?.ids ?? []
  const everyone = compose?.everyone !== false
  const cohorts = data?.edges.map((edge) => edge.node) ?? []
  const known = new Set(cohorts.map((cohort) => cohort.id))
  const missing = isPending ? [] : chosen.filter((id) => !known.has(id))
  const needle = search.trim().toLowerCase()
  const visible = cohorts.filter((cohort) => cohort.definition.name.toLowerCase().includes(needle))
  const full = chosen.length >= MAX_COHORTS
  if ((state.groupBy?.length ?? 0) >= 2) {
    return (
      <p className="text-xs text-muted-foreground" data-testid="cohort-compare-blocked">
        Remove one grouping to compare cohorts.
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-2" data-testid="cohort-compare">
      {cohorts.length >= SEARCHABLE_FROM ? (
        <Input
          aria-label="Search cohorts"
          className="h-7 text-xs"
          placeholder="Search cohorts"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      ) : null}
      {cohorts.length === 0 && !isPending ? (
        <p className="text-xs text-muted-foreground">No saved cohorts yet.</p>
      ) : null}
      <div className="flex max-h-48 flex-col gap-1 overflow-auto">
        {visible.map((cohort) => {
          const isChosen = chosen.includes(cohort.id)
          return (
            <Switch
              key={cohort.id}
              size="sm"
              className="text-xs"
              isSelected={isChosen}
              isDisabled={!isChosen && full}
              onChange={(next) =>
                onChange(
                  withIds(
                    state,
                    next ? [...chosen, cohort.id] : chosen.filter((id) => id !== cohort.id),
                    everyone,
                  ),
                )
              }
            >
              {cohort.definition.name}
            </Switch>
          )
        })}
      </div>
      {missing.map((id) => (
        <div key={id} className="flex items-center gap-1 text-xs" data-testid="unknown-cohort">
          <span className="text-muted-foreground">{UNKNOWN_COHORT}</span>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={`Remove unknown cohort ${id}`}
            onPress={() =>
              onChange(
                withIds(
                  state,
                  chosen.filter((other) => other !== id),
                  everyone,
                ),
              )
            }
          >
            <XIcon />
          </Button>
        </div>
      ))}
      {full ? (
        <p className="text-xs text-muted-foreground">At most {MAX_COHORTS} cohorts.</p>
      ) : null}
      <Switch
        size="sm"
        className="text-xs"
        isSelected={everyone}
        isDisabled={chosen.length === 0}
        onChange={(next) => onChange(withIds(state, chosen, next))}
      >
        Include everyone
      </Switch>
      <p className="text-xs text-muted-foreground">Members as of the end of the range.</p>
    </div>
  )
}
