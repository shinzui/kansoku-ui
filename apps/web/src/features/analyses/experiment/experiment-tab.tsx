import type { MetricQuery } from "@kansoku-ui/api"
import { ResultTable } from "@kansoku-ui/charts"
import { Input } from "@kansoku-ui/ui/components/input"
import { useQuery } from "@tanstack/react-query"
import { useId, useMemo } from "react"

import { DateRangeControl, FilterEditor, queryOfState } from "@/features/explore"
import { useConnection } from "@/lib/connection"
import { metricQuery } from "@/lib/queries"
import { RightSidebarContent } from "@/shell/right-sidebar"
import type { TabKindProps } from "@/shell/tabs/registry"

import { AnalysisResult, RunBar, useAnalysis } from "../analysis-result"
import { ChoiceToggle, EventNameInput, Section } from "../controls"
import { FunnelOptions, GroupByFields } from "../funnel/funnel-builder"
import { EntriesCaption, TimingTable } from "../funnel/funnel-tab"
import { type ExperimentState, type ExperimentView, withView } from "./experiment-state"

const VIEWS: readonly { id: ExperimentView; label: string; description: string }[] = [
  { id: "exposures", label: "Exposures", description: "Approximate exposures per variant." },
  {
    id: "diagnostics",
    label: "Diagnostics",
    description: "Exact exposure diagnostics: contamination and first-assignment shares.",
  },
  {
    id: "conversion",
    label: "Conversion",
    description: "Exact post-exposure conversion per variant.",
  },
  { id: "funnel", label: "Funnel", description: "Post-exposure funnel per variant." },
]

const USER_ONLY = ["user", "cohort"] as const

/** The range's observed experiments, suggested beside free text. */
function ExperimentField({
  state,
  onChange,
}: {
  state: ExperimentState
  onChange: (experiment: string) => void
}) {
  const { active } = useConnection()
  const listId = useId()
  const exposures = useMemo(
    () =>
      queryOfState({
        view: "exposures",
        route: "experiments",
        from: state.from,
        to: state.to,
        filters: [],
      } as ExperimentState) as MetricQuery,
    [state.from, state.to],
  )
  const { data } = useQuery(metricQuery(active.id, exposures))
  const names = useMemo(
    () => [
      ...new Set(
        (data?.points ?? []).flatMap((point) =>
          point.group.experiment ? [point.group.experiment] : [],
        ),
      ),
    ],
    [data],
  )
  return (
    <Section label="Experiment">
      <Input
        aria-label="Experiment"
        className="h-8 text-xs"
        list={listId}
        placeholder="checkout_copy"
        value={state.experiment ?? ""}
        onChange={(event) => onChange(event.target.value.trim())}
      />
      <datalist id={listId} data-testid="experiment-suggestions">
        {names.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </Section>
  )
}

export function ExperimentTab({ tab, update }: TabKindProps<ExperimentState>) {
  const state = tab.state
  const query = useMemo(() => queryOfState(state), [state])
  const analysis = useAnalysis(query)
  const patch = (fields: Partial<ExperimentState>) => {
    const next = { ...state, ...fields } as Record<string, unknown>
    for (const key of Object.keys(next)) {
      if (next[key] === undefined) delete next[key]
    }
    update(next as ExperimentState)
  }
  const bucketed = state.view === "exposures" || state.view === "diagnostics"
  const funnel = state.route === "experiments/funnel" ? state : null
  const selectedEvents = useMemo(() => (funnel ? funnel.steps.filter(Boolean) : []), [funnel])
  return (
    <>
      <RightSidebarContent>
        <div className="flex flex-col gap-4" data-testid="experiment-builder">
          <DateRangeControl
            route={state.route}
            value={{
              from: state.from,
              to: state.to,
              ...(bucketed ? { timeGrain: state.timeGrain } : {}),
            }}
            onChange={({ from, to, timeGrain }) =>
              patch({ from, to, ...(bucketed && timeGrain ? { timeGrain } : {}) })
            }
          />
          <ExperimentField state={state} onChange={(experiment) => patch({ experiment })} />
          <ChoiceToggle
            label="Measure"
            description
            value={state.view}
            options={VIEWS}
            onChange={(view) => update(withView(state, view))}
          />
          {state.route === "experiments/conversion" ? (
            <Section label="Conversion event">
              <EventNameInput
                label="Conversion event"
                value={state.event}
                onChange={(event) => patch({ event } as Partial<ExperimentState>)}
              />
            </Section>
          ) : null}
          {funnel ? (
            <FunnelOptions
              value={funnel}
              onChange={(fields) => patch(fields as Partial<ExperimentState>)}
            />
          ) : null}
          <GroupByFields
            value={state.groupBy}
            selectedEvents={selectedEvents}
            {...(funnel ? {} : { allowedNamespaces: USER_ONLY })}
            onChange={(groupBy) => patch({ groupBy })}
          />
          <Section label="Filters">
            <FilterEditor
              value={state.filters}
              selectedEvents={selectedEvents}
              {...(funnel ? {} : { allowedNamespaces: USER_ONLY })}
              onChange={(filters) => patch({ filters })}
            />
          </Section>
          <RunBar
            problems={analysis.problems}
            isFetching={analysis.isFetching}
            onRun={analysis.run}
          />
        </div>
      </RightSidebarContent>
      <AnalysisResult
        tabId={tab.id}
        title="Experiment"
        query={query}
        analysis={analysis}
        kind={state.kind}
        onKindChange={(kind) => patch({ kind })}
        caption={
          <>
            {state.view === "exposures" ? (
              <p className="text-xs text-muted-foreground" data-testid="experiment-caption">
                Approximate counts (raw identity sketch).
              </p>
            ) : null}
            {state.view === "conversion" ? (
              <p className="text-xs text-muted-foreground" data-testid="experiment-caption">
                No significance test: kansoku does not compute one.
              </p>
            ) : null}
            {state.view === "funnel" ? <EntriesCaption result={analysis.result} /> : null}
          </>
        }
        footer={
          analysis.result && state.view === "diagnostics" ? (
            <ResultTable result={analysis.result} />
          ) : analysis.result && state.view === "funnel" ? (
            <TimingTable result={analysis.result} />
          ) : null
        }
      />
    </>
  )
}
