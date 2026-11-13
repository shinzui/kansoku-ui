import { type MetricResult } from "@kansoku-ui/api"
import { toFunnelSteps } from "@kansoku-ui/charts"
import { Switch } from "@kansoku-ui/ui/components/switch"
import { useMemo } from "react"

import { DateRangeControl, FilterEditor, queryOfState } from "@/features/explore"
import { SaveAnalysisControl } from "@/features/insights/save-control"
import { formatDuration, formatNumber } from "@/lib/format"
import { RightSidebarContent } from "@/shell/right-sidebar"
import type { TabKindProps } from "@/shell/tabs/registry"

import { AnalysisResult, RunBar, useAnalysis } from "../analysis-result"
import { ChoiceToggle, Section } from "../controls"
import { FunnelOptions, GroupByFields } from "./funnel-builder"
import type { FunnelState } from "./funnel-state"

/** "N attempts": entries count every attempt, including partial ones, and are not a step. */
export function EntriesCaption({ result }: { result: MetricResult | undefined }) {
  const entries = result ? toFunnelSteps(result).flatMap((funnel) => funnel.entries ?? []) : []
  if (entries.length === 0) return null
  const total = entries.reduce((sum, value) => sum + value, 0)
  return (
    <p className="text-sm" data-testid="funnel-entries">
      {formatNumber(total, { compact: false })} attempts
    </p>
  )
}

/** Time to convert per step, from the second step on. */
export function TimingTable({ result }: { result: MetricResult }) {
  const funnels = toFunnelSteps(result)
  const rows = funnels.flatMap((funnel) =>
    funnel.steps
      .filter((step) => step.p50Seconds !== null)
      .map((step) => ({ group: funnel.group, ...step })),
  )
  if (rows.length === 0) return null
  return (
    <table className="w-full text-xs" data-testid="timing-table">
      <thead>
        <tr className="border-b text-left text-muted-foreground">
          {funnels.length > 1 ? <th className="py-1 font-medium">Group</th> : null}
          <th className="py-1 font-medium">Step</th>
          <th className="py-1 font-medium">p50</th>
          <th className="py-1 font-medium">p90</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.group}|${row.index}`} className="border-b">
            {funnels.length > 1 ? <td className="py-1">{row.group}</td> : null}
            <td className="py-1">
              {row.index}. {row.step}
            </td>
            <td className="py-1">{formatDuration(row.p50Seconds ?? 0)}</td>
            <td className="py-1">{formatDuration(row.p90Seconds ?? 0)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function FunnelTab({ tab, update }: TabKindProps<FunnelState>) {
  const state = tab.state
  const query = useMemo(() => queryOfState(state), [state])
  const analysis = useAnalysis(query)
  const selectedEvents = useMemo(() => state.steps.filter(Boolean), [state.steps])
  const patch = (fields: Partial<FunnelState>) => {
    const next = { ...state, ...fields } as Record<string, unknown>
    for (const key of Object.keys(next)) {
      if (next[key] === undefined) delete next[key]
    }
    update(next as FunnelState)
  }
  const strict = state.mode === "strict"
  const timed = state.measure === "time_to_convert"
  return (
    <>
      <RightSidebarContent>
        <div className="flex flex-col gap-4" data-testid="funnel-builder">
          <DateRangeControl
            route="funnel"
            value={{ from: state.from, to: state.to }}
            onChange={({ from, to }) => patch({ from, to })}
          />
          <FunnelOptions
            value={state}
            onChange={(fields) => patch(fields as Partial<FunnelState>)}
          />
          <GroupByFields
            value={state.groupBy}
            selectedEvents={selectedEvents}
            onChange={(groupBy) => patch({ groupBy })}
          />
          <Section label="Filters">
            <FilterEditor
              value={state.filters}
              selectedEvents={selectedEvents}
              // Strict funnels reject event filters so that interruptions stay visible.
              {...(strict ? { allowedNamespaces: ["user", "cohort"] } : {})}
              onChange={(filters) => patch({ filters })}
            />
          </Section>
          <ChoiceToggle
            label="Aggregate"
            value={state.aggregate ?? "users"}
            options={[
              { id: "users", label: "Users" },
              { id: "organizations", label: "Organizations" },
            ]}
            onChange={(aggregate) => patch({ aggregate })}
          />
          <RunBar
            problems={analysis.problems}
            isFetching={analysis.isFetching}
            onRun={analysis.run}
          />
        </div>
      </RightSidebarContent>
      <AnalysisResult
        tabId={tab.id}
        title="Funnel"
        actions={<SaveAnalysisControl tab={tab} update={update} />}
        query={query}
        analysis={analysis}
        kind={state.kind}
        onKindChange={(kind) => patch({ kind })}
        caption={
          <div className="flex items-center gap-3">
            <EntriesCaption result={analysis.result} />
            {timed ? (
              <Switch
                size="sm"
                className="text-xs"
                isSelected={state.showTiming !== false}
                onChange={(showTiming) => patch({ showTiming })}
              >
                Show timing table
              </Switch>
            ) : null}
          </div>
        }
        footer={
          timed && state.showTiming !== false && analysis.result ? (
            <TimingTable result={analysis.result} />
          ) : null
        }
      />
    </>
  )
}
