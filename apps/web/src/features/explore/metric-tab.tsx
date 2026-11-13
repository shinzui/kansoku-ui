import { todayUtc } from "@kansoku-ui/api"
import type { SelectedPoint } from "@kansoku-ui/charts"
import { ChartLineIcon } from "lucide-react"
import { useCallback, useMemo } from "react"

import { SaveAnalysisControl } from "@/features/insights/save-control"
import { useRightSheet } from "@/shell/right-sheet"
import { RightSidebarContent } from "@/shell/right-sidebar"
import { registerTabKind, type TabKindProps } from "@/shell/tabs/registry"

import { ChartOptionsPanel } from "./chart-options/panel"
import { PENDING_LABELS, partQueriesOf, useCompositionLabels } from "./composition"
import { encodePointRef } from "./point-ref"
import { QueryPanel } from "./query-panel"
import { ResultPanel, useTabKinds } from "./result-panel"
import { isCoveredRoute, valueKindFor } from "./routes"
import { type MetricTabState, metricTabSearchSchema, queryOfState } from "./search"
import { useMetricResults } from "./use-metric-results"

export function createDefaultMetricState(): MetricTabState {
  const today = todayUtc()
  return {
    route: "page-views",
    from: today.subtract({ days: 30 }).toString(),
    to: today.toString(),
    timeGrain: "day",
    filters: [],
  }
}

function MetricTab({ tab, update }: TabKindProps<MetricTabState>) {
  const { open } = useRightSheet()
  const state = tab.state
  const query = useMemo(() => queryOfState(state), [state])
  const labels = useCompositionLabels(state.compose)
  const parts = useMemo(() => {
    const route = isCoveredRoute(state.route) ? state.route : "events"
    const measure =
      state.route === "sessions" || state.route === "acquisition" ? state.measure : undefined
    return partQueriesOf(state, query, labels, valueKindFor(route, measure))
  }, [state, query, labels])
  const { problems, parts: answers, composed, isFetching, refetch } = useMetricResults(parts)
  const result = problems.length > 0 || labels === PENDING_LABELS ? undefined : composed
  const { kind } = useTabKinds(state, query, result)
  const onPointSelect = useCallback(
    (point: SelectedPoint) =>
      open({ kind: "point", ref: encodePointRef(tab.id, point.seriesKey, point.bucket) }),
    [open, tab.id],
  )
  return (
    <>
      <RightSidebarContent>
        <QueryPanel
          state={state}
          query={query}
          onChange={update}
          problems={problems}
          isFetching={isFetching}
          onRun={refetch}
        />
        {result ? (
          <ChartOptionsPanel
            kind={kind}
            result={result}
            state={state}
            query={query}
            onChange={update}
          />
        ) : null}
      </RightSidebarContent>
      <ResultPanel
        tab={tab}
        state={state}
        query={query}
        result={result}
        parts={parts}
        failures={
          problems.length > 0
            ? []
            : answers.flatMap(({ part, error }) => (error ? [{ label: part.label, error }] : []))
        }
        isFetching={isFetching}
        isBlocked={problems.length > 0}
        onRetry={refetch}
        onChange={update}
        onPointSelect={onPointSelect}
        actions={<SaveAnalysisControl tab={tab} update={update} />}
      />
    </>
  )
}

registerTabKind("metric", {
  label: "Metric",
  icon: ChartLineIcon,
  searchSchema: metricTabSearchSchema as never,
  component: MetricTab,
  createDefault: createDefaultMetricState,
})
