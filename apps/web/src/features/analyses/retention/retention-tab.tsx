import { alignRetentionQuery } from "@kansoku-ui/api"
import { Switch } from "@kansoku-ui/ui/components/switch"
import { useMemo } from "react"

import { queryOfState, SimpleSelect } from "@/features/explore"
import { SaveAnalysisControl } from "@/features/insights/save-control"
import { RightSidebarContent } from "@/shell/right-sidebar"
import type { TabKindProps } from "@/shell/tabs/registry"

import { AnalysisResult, RunBar, useAnalysis } from "../analysis-result"
import { ChoiceToggle, Section } from "../controls"
import { RetentionOptions } from "./retention-options"
import { DEFAULT_OFFSETS, type RetentionState } from "./retention-state"

export function RetentionTab({ tab, update }: TabKindProps<RetentionState>) {
  const state = tab.state
  // A weekly or monthly cohort starts on its period's first day, in the request and the cache key.
  const query = useMemo(() => alignRetentionQuery(queryOfState(state)), [state])
  const analysis = useAnalysis(query)
  const patch = (fields: Partial<RetentionState>) => {
    const next = { ...state, ...fields } as Record<string, unknown>
    for (const key of Object.keys(next)) {
      if (next[key] === undefined) delete next[key]
    }
    update(next as RetentionState)
  }
  const percent = state.percent !== false
  const options = useMemo(
    () => ({
      retentionValues: percent ? ("percent" as const) : ("count" as const),
      ariaDescription: "Offsets not yet observable are blank.",
      ...(state.curves ? { retentionCurves: state.curves } : {}),
      ...(state.trendOffset ? { retentionTrendOffset: state.trendOffset } : {}),
    }),
    [percent, state.curves, state.trendOffset],
  )
  const grouped = (state.groupBy?.length ?? 0) > 0
  const days = state.days ?? DEFAULT_OFFSETS
  return (
    <>
      <RightSidebarContent>
        <div className="flex flex-col gap-4" data-testid="retention-builder">
          <RetentionOptions state={state} patch={patch} />
          <RunBar
            problems={analysis.problems}
            isFetching={analysis.isFetching}
            onRun={analysis.run}
          />
        </div>
      </RightSidebarContent>
      <AnalysisResult
        tabId={tab.id}
        title="Retention"
        actions={<SaveAnalysisControl tab={tab} update={update} />}
        query={query}
        analysis={analysis}
        kind={state.kind}
        onKindChange={(kind) => patch({ kind })}
        options={options}
        caption={
          <div className="flex flex-wrap items-center gap-3">
            {grouped && state.kind === "retention-curves" ? (
              <ChoiceToggle
                label="Lines"
                value={state.curves ?? "segments"}
                options={[
                  { id: "cohorts", label: "Cohort days" },
                  { id: "segments", label: "Segments" },
                ]}
                onChange={(curves) => patch({ curves })}
              />
            ) : null}
            {grouped && state.kind === "retention-trend" ? (
              <Section label="Offset">
                <SimpleSelect
                  label="Offset"
                  value={String(state.trendOffset ?? days[0] ?? "")}
                  options={days.map((day) => ({ id: String(day), label: `Day ${day}` }))}
                  onChange={(id) => patch({ trendOffset: Number(id) })}
                />
              </Section>
            ) : null}
            <Switch
              size="sm"
              className="text-xs"
              isSelected={percent}
              onChange={(next) => patch({ percent: next })}
            >
              Show percentages
            </Switch>
            <p className="text-xs text-muted-foreground">Blank cells are not yet observable.</p>
          </div>
        }
      />
    </>
  )
}
