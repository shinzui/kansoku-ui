import type { MetricResult } from "@kansoku-ui/api"
import { composeResults, ErrorState, METRIC_PART_KEY, RankedTable } from "@kansoku-ui/charts"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@kansoku-ui/ui/components/toggle-group"
import { useMemo, useState } from "react"

import { useOpenInExplorer } from "@/features/overview/open-in-explorer"

import type { Breakdown, BreakdownColumn, BreakdownView } from "./breakdowns"
import { BlockedNotice, OpenInExplorerButton, useAnswers } from "./headline-strip"
import { useReport } from "./report-context"
import { applyFilters } from "./scope"
import { type Period, REPORT_DIMENSIONS, type ReportFilter, valueLabel } from "./search"

interface PlannedColumn {
  column: BreakdownColumn
  queries: ReturnType<BreakdownColumn["queries"]>
}

/** The columns a view can show under the report's filters, and those it leaves out. */
function planView(view: BreakdownView, filters: readonly ReportFilter[], period: Period) {
  const shown: PlannedColumn[] = []
  const hidden: { column: BreakdownColumn; blocked: ReportFilter[] }[] = []
  for (const column of view.columns) {
    const applied = applyFilters(column.population, filters)
    if (applied.blocked.length > 0) hidden.push({ column, blocked: applied.blocked })
    else shown.push({ column, queries: column.queries(period, applied.filters, view.dimension) })
  }
  return { shown, hidden }
}

function hiddenText(hidden: { column: BreakdownColumn; blocked: ReportFilter[] }[]): string {
  const columns = hidden.map(({ column }) => column.label).join(" and ")
  const labels = [
    ...new Set(
      hidden.flatMap(({ blocked }) =>
        blocked.map((filter) => REPORT_DIMENSIONS[filter.dimension].label),
      ),
    ),
  ]
  return `${columns} not shown: not available with a ${labels.join(" or ")} filter`
}

function ViewBody({ view, title }: { view: BreakdownView; title: string }) {
  const { filters, current: period } = useReport()
  const open = useOpenInExplorer()
  const { shown, hidden } = useMemo(() => planView(view, filters, period), [view, filters, period])
  const queries = useMemo(() => shown.flatMap((planned) => planned.queries), [shown])
  const answers = useAnswers(queries)
  const columns = useMemo(
    () => shown.map(({ column }) => ({ label: column.label, valueKind: column.valueKind })),
    [shown],
  )
  const composed = useMemo(() => {
    if (!answers.data) return null
    let offset = 0
    const parts = shown.map(({ column, queries: own }) => {
      const results: MetricResult[] = (answers.data as MetricResult[]).slice(
        offset,
        offset + own.length,
      )
      offset += own.length
      return { id: column.label, label: column.label, result: column.reduce(results) }
    })
    return composeResults(parts, METRIC_PART_KEY)
  }, [answers.data, shown])
  const allNull =
    composed !== null &&
    view.allNullNotice !== undefined &&
    composed.points.every((point) => (point.group[view.dimension] ?? null) === null)
  const first = shown[0]?.queries[0]

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground" data-testid="breakdown-subtitle">
          {hidden.length > 0 ? hiddenText(hidden) : "Over the whole period"}
        </p>
        {first ? (
          <OpenInExplorerButton
            label={`${title} ${view.label}`}
            onPress={() => open(first, "bar", `${title}: ${view.label}`)}
          />
        ) : null}
      </div>
      {shown.length === 0 ? (
        <BlockedNotice
          population={hidden[0]?.column.population ?? "event"}
          blocked={hidden[0]?.blocked ?? []}
        />
      ) : answers.error ? (
        <ErrorState error={answers.error} />
      ) : allNull ? (
        <p className="text-sm text-muted-foreground" data-testid="breakdown-notice">
          {view.allNullNotice}
        </p>
      ) : composed ? (
        <RankedTable
          result={composed}
          dimension={view.dimension}
          columns={columns}
          valueHeader={view.valueHeader}
          valueLabel={(value) => valueLabel(view.dimension, value)}
          ariaLabel={`${title}: ${view.label}`}
        />
      ) : (
        <Skeleton className="h-64 w-full" />
      )}
    </div>
  )
}

/** A card of ranked tables over one subject, one view at a time. */
export function BreakdownPanel({ breakdown }: { breakdown: Breakdown }) {
  const [viewId, setViewId] = useState(breakdown.views[0]?.id ?? "")
  const view = breakdown.views.find((candidate) => candidate.id === viewId) ?? breakdown.views[0]
  const Icon = breakdown.icon
  if (!view) return null
  return (
    <Card data-testid={`breakdown-${breakdown.id}`} className="min-w-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Icon className="size-4 text-muted-foreground" />
          {breakdown.title}
        </CardTitle>
        {breakdown.views.length > 1 ? (
          <ToggleGroup
            aria-label={`${breakdown.title} view`}
            selectionMode="single"
            disallowEmptySelection
            size="sm"
            variant="outline"
            spacing={0}
            selectedKeys={[view.id]}
            onSelectionChange={(keys) => {
              const [next] = [...keys]
              if (next) setViewId(String(next))
            }}
          >
            {breakdown.views.map((option) => (
              <ToggleGroupItem key={option.id} id={option.id} className="text-xs">
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
      </CardHeader>
      <CardContent>
        <ViewBody key={view.id} view={view} title={breakdown.title} />
      </CardContent>
    </Card>
  )
}
