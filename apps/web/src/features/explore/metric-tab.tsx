import { todayUtc } from "@kansoku-ui/api"
import type { SelectedPoint } from "@kansoku-ui/charts"
import { ChartLineIcon } from "lucide-react"
import { useCallback, useMemo } from "react"

import { useRightSheet } from "@/shell/right-sheet"
import { RightSidebarContent } from "@/shell/right-sidebar"
import { registerTabKind, type TabKindProps } from "@/shell/tabs/registry"

import { encodePointRef } from "./point-ref"
import { QueryPanel } from "./query-panel"
import { ResultPanel } from "./result-panel"
import { type MetricTabState, metricTabSearchSchema, queryOfState } from "./search"
import { useMetricResult } from "./use-metric-result"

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
  const { problems, answer } = useMetricResult(query)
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
          onChange={update}
          problems={problems}
          isFetching={answer.isFetching}
          onRun={() => void answer.refetch()}
        />
      </RightSidebarContent>
      <ResultPanel
        tab={tab}
        state={state}
        query={query}
        result={problems.length > 0 ? undefined : answer.data}
        error={problems.length > 0 ? null : answer.error}
        isFetching={answer.isFetching}
        isBlocked={problems.length > 0}
        onRetry={() => void answer.refetch()}
        onChange={update}
        onPointSelect={onPointSelect}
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
