import { type FilterGroup, type GroupBy, type MetricPoint, toSearch } from "@kansoku-ui/api"
import {
  COHORT_PART_KEY,
  formatBucket,
  formatValue,
  groupKeysOf,
  groupValueLabel,
  isStructuralKey,
  keyLabel,
  METRIC_PART_KEY,
  seriesKeyOf,
} from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { SheetDescription, SheetHeader, SheetTitle } from "@kansoku-ui/ui/components/sheet"
import { useMemo } from "react"

import { registerSheet, type SheetProps } from "@/shell/right-sheet"
import { updateState, useTabs } from "@/shell/tabs/store"

import { PENDING_LABELS, partQueriesOf, useCompositionLabels } from "./composition"
import { decodePointRef } from "./point-ref"
import { isCoveredRoute, valueKindFor } from "./routes"
import { type MetricTabState, queryOfState } from "./search"
import { useMetricResults } from "./use-metric-results"

/** The filter that keeps only this point: one AND group per dimension, `unset` for a missing value. */
export function filtersForPoint(point: Pick<MetricPoint, "group">): FilterGroup[] {
  return Object.entries(point.group)
    .filter(([dimension]) => !isStructuralKey(dimension))
    .map(([dimension, value]) => ({
      terms: [
        value === null
          ? { dimension, op: "unset" as const }
          : { dimension, op: "eq" as const, value },
      ],
    }))
}

function PointSheet({ entityRef, close }: SheetProps) {
  const { tabs } = useTabs()
  const reference = useMemo(() => decodePointRef(entityRef), [entityRef])
  const tab = tabs.find((candidate) => candidate.id === reference?.tabId)
  const state = tab?.state as MetricTabState | undefined
  const query = useMemo(() => (state ? queryOfState(state) : null), [state])
  const labels = useCompositionLabels(state?.compose)
  const parts = useMemo(
    () => (state && query ? partQueriesOf(state, query, labels) : []),
    [state, query, labels],
  )
  // The tab's cached answers, or the same queries again after a reload.
  const { composed, isPending: answersPending } = useMetricResults(parts)
  const namesPending = labels === PENDING_LABELS
  const result = namesPending ? undefined : composed
  const isPending = answersPending || namesPending
  const point = useMemo(() => {
    if (!result || !reference) return null
    const keys = groupKeysOf(result)
    return (
      result.points.find(
        (candidate) =>
          candidate.bucket === reference.bucket &&
          (seriesKeyOf(candidate.group, keys) || "value") === reference.seriesKey,
      ) ?? null
    )
  }, [result, reference])

  if (!point || !state || !tab || !query) {
    return (
      <SheetHeader>
        <SheetTitle>Point</SheetTitle>
        <SheetDescription>
          {!tab
            ? "This tab no longer exists."
            : isPending
              ? "Loading this point…"
              : "This point is not in the current answer."}
        </SheetDescription>
      </SheetHeader>
    )
  }
  const dimensions = Object.keys(point.group).filter((key) => !isStructuralKey(key))
  const route = isCoveredRoute(state.route) ? state.route : "events"
  const measure =
    state.route === "sessions" || state.route === "acquisition" ? state.measure : undefined
  // A metric part has its own units; everything else is in the tab's.
  const metricPart = parts.find(
    (part) => part.partKey === METRIC_PART_KEY && part.label === point.group[METRIC_PART_KEY],
  )
  const valueKind = metricPart?.valueKind ?? valueKindFor(route, measure)
  const cohortPart = parts.find(
    (part) =>
      part.partKey === COHORT_PART_KEY &&
      part.id !== "everyone" &&
      part.label === point.group[COHORT_PART_KEY],
  )
  return (
    <>
      <SheetHeader>
        <SheetTitle>Point</SheetTitle>
        <SheetDescription>{formatBucket(point.bucket, query.timeGrain)}</SheetDescription>
      </SheetHeader>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 px-4 text-sm">
        {Object.entries(point.group).map(([key, value]) => (
          <div key={key} className="contents">
            <dt className="text-muted-foreground">{keyLabel(key)}</dt>
            <dd data-testid={`point-${key}`}>{groupValueLabel(value)}</dd>
          </div>
        ))}
        <dt className="text-muted-foreground">Value</dt>
        <dd data-testid="point-value">{formatValue(point.value, valueKind)}</dd>
      </dl>
      <div className="flex flex-col items-start gap-2 px-4">
        {cohortPart ? (
          <Button
            variant="outline"
            size="sm"
            onPress={() => {
              close()
              const { compose: _compared, ...rest } = state
              updateState(tab.id, { ...rest, filters: toSearch(cohortPart.query).filters })
            }}
          >
            Filter to this cohort
          </Button>
        ) : null}
        {dimensions.length > 0 ? (
          <Button
            variant="outline"
            size="sm"
            onPress={() => {
              close()
              updateState(tab.id, {
                ...state,
                filters: [...state.filters, ...filtersForPoint(point)],
              })
            }}
          >
            Add as filter
          </Button>
        ) : null}
        {dimensions.map((dimension) => (
          <Button
            key={dimension}
            variant="outline"
            size="sm"
            onPress={() => {
              close()
              updateState(tab.id, { ...state, groupBy: [dimension] as GroupBy })
            }}
          >
            Group by only {dimension}
          </Button>
        ))}
      </div>
    </>
  )
}

registerSheet("point", PointSheet)
