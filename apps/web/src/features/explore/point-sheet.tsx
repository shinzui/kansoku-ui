import type { FilterGroup, GroupBy, MetricPoint } from "@kansoku-ui/api"
import {
  formatBucket,
  formatValue,
  groupKeysOf,
  groupValueLabel,
  seriesKeyOf,
  structuralKeys,
} from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { SheetDescription, SheetHeader, SheetTitle } from "@kansoku-ui/ui/components/sheet"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"

import { useConnection } from "@/lib/connection"
import { metricQuery } from "@/lib/queries"
import { registerSheet, type SheetProps } from "@/shell/right-sheet"
import { updateState, useTabs } from "@/shell/tabs/store"

import { decodePointRef } from "./point-ref"
import { isCoveredRoute, valueKindFor } from "./routes"
import { type MetricTabState, queryOfState } from "./search"

/** The filter that keeps only this point: one AND group per dimension, `unset` for a missing value. */
export function filtersForPoint(point: Pick<MetricPoint, "group">): FilterGroup[] {
  return Object.entries(point.group)
    .filter(([dimension]) => !structuralKeys.has(dimension))
    .map(([dimension, value]) => ({
      terms: [
        value === null
          ? { dimension, op: "unset" as const }
          : { dimension, op: "eq" as const, value },
      ],
    }))
}

function PointSheet({ entityRef, close }: SheetProps) {
  const { active } = useConnection()
  const { tabs } = useTabs()
  const reference = useMemo(() => decodePointRef(entityRef), [entityRef])
  const tab = tabs.find((candidate) => candidate.id === reference?.tabId)
  const state = tab?.state as MetricTabState | undefined
  const query = useMemo(() => (state ? queryOfState(state) : null), [state])
  // The tab's cached answer, or the same query again after a reload.
  const { data: result, isPending } = useQuery({
    ...metricQuery(active.id, query as never),
    enabled: query !== null,
  })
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
  const dimensions = Object.keys(point.group).filter((key) => !structuralKeys.has(key))
  const route = isCoveredRoute(state.route) ? state.route : "events"
  const measure =
    state.route === "sessions" || state.route === "acquisition" ? state.measure : undefined
  return (
    <>
      <SheetHeader>
        <SheetTitle>Point</SheetTitle>
        <SheetDescription>{formatBucket(point.bucket, query.timeGrain)}</SheetDescription>
      </SheetHeader>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 px-4 text-sm">
        {Object.entries(point.group).map(([key, value]) => (
          <div key={key} className="contents">
            <dt className="text-muted-foreground">{key}</dt>
            <dd data-testid={`point-${key}`}>{groupValueLabel(value)}</dd>
          </div>
        ))}
        <dt className="text-muted-foreground">Value</dt>
        <dd data-testid="point-value">{formatValue(point.value, valueKindFor(route, measure))}</dd>
      </dl>
      <div className="flex flex-col items-start gap-2 px-4">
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
