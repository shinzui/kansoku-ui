import { type MetricQuery, type MetricResult, normalizeQuery } from "@kansoku-ui/api"
import { composeResults, ErrorState, METRIC_PART_KEY, RankedTable } from "@kansoku-ui/charts"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@kansoku-ui/ui/components/toggle-group"
import { useRouter } from "@tanstack/react-router"
import { useCallback, useMemo, useState } from "react"

import { useOpenInExplorer } from "@/features/overview/open-in-explorer"
import { links } from "@/lib/links"

import type { Breakdown, BreakdownColumn, BreakdownView } from "./breakdowns"
import { BlockedNotice, OpenInExplorerButton, useAnswers } from "./headline-strip"
import { useReport } from "./report-context"
import { applyFilters, scopeQuery } from "./scope"
import { type Period, REPORT_DIMENSIONS, type ReportFilter, valueLabel } from "./search"
import { isReportDimension, type ReportTabId } from "./segment"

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
    else {
      const queries = column.queries(period, applied.filters, view.dimension).map(scopeQuery)
      shown.push({ column, queries })
    }
  }
  return { shown, hidden }
}

/**
 * Each distinct query once, and for each column the positions of its answers: columns share the
 * session count they are weighted by, and one panel need not ask kansoku for it twice.
 */
export function distinctQueries(shown: readonly { queries: readonly MetricQuery[] }[]): {
  queries: MetricQuery[]
  slots: number[][]
} {
  const positions = new Map<string, number>()
  const queries: MetricQuery[] = []
  const slots = shown.map((planned) =>
    planned.queries.map((query) => {
      const key = JSON.stringify(normalizeQuery(query))
      let slot = positions.get(key)
      if (slot === undefined) {
        slot = queries.length
        positions.set(key, slot)
        queries.push(query)
      }
      return slot
    }),
  )
  return { queries, slots }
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

/**
 * Each row opens the segment page for its value, under the filters this panel was computed with,
 * so the page's numbers are the row's. Rows of a grouping that is no report dimension (exit page)
 * are not links.
 */
function useRowHref(view: BreakdownView, tab: ReportTabId) {
  const router = useRouter()
  const { search, filters } = useReport()
  const { dimension } = view
  return useCallback(
    (value: string | null) =>
      isReportDimension(dimension)
        ? router.buildLocation(
            links.reportSegment({
              dimension,
              value,
              tab,
              search: { ...search, filter: filters.length > 0 ? filters : undefined },
            }) as never,
          ).href
        : "",
    [router, search, filters, dimension, tab],
  )
}

function ViewBody({ view, title, tab }: { view: BreakdownView; title: string; tab: ReportTabId }) {
  const { filters, current: period } = useReport()
  const open = useOpenInExplorer()
  const rowHref = useRowHref(view, tab)
  const { shown, hidden } = useMemo(() => planView(view, filters, period), [view, filters, period])
  const { queries, slots } = useMemo(() => distinctQueries(shown), [shown])
  const answers = useAnswers(queries)
  const columns = useMemo(
    () => shown.map(({ column }) => ({ label: column.label, valueKind: column.valueKind })),
    [shown],
  )
  const composed = useMemo(() => {
    if (!answers.data) return null
    const data = answers.data
    const parts = shown.map(({ column }, at) => {
      const results = (slots[at] ?? []).map((slot) => data[slot] as MetricResult)
      return { id: column.label, label: column.label, result: column.reduce(results) }
    })
    return composeResults(parts, METRIC_PART_KEY)
  }, [answers.data, shown, slots])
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
      ) : composed && composed.points.length === 0 && view.emptyNotice ? (
        <p className="text-sm text-muted-foreground" data-testid="breakdown-notice">
          {view.emptyNotice}
        </p>
      ) : composed ? (
        <RankedTable
          result={composed}
          dimension={view.dimension}
          columns={columns}
          valueHeader={view.valueHeader}
          valueLabel={(value) => valueLabel(view.dimension, value)}
          ariaLabel={`${title}: ${view.label}`}
          {...(isReportDimension(view.dimension) ? { rowHref } : {})}
        />
      ) : (
        <Skeleton className="h-64 w-full" />
      )}
    </div>
  )
}

/**
 * A card of ranked tables over one subject, one view at a time. `tab` is where a segment page
 * opened from one of its rows returns to.
 */
export function BreakdownPanel({ breakdown, tab }: { breakdown: Breakdown; tab: ReportTabId }) {
  const [viewId, setViewId] = useState(breakdown.views[0]?.id ?? "")
  const view = breakdown.views.find((candidate) => candidate.id === viewId) ?? breakdown.views[0]
  const Icon = breakdown.icon
  if (!view) return null
  return (
    <Card
      data-testid={`breakdown-${breakdown.id}`}
      className={breakdown.wide ? "min-w-0 xl:col-span-2" : "min-w-0"}
    >
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Icon className="size-4 text-muted-foreground" />
            {breakdown.title}
          </CardTitle>
          {breakdown.subtitle ? (
            <p className="text-xs text-muted-foreground">{breakdown.subtitle}</p>
          ) : null}
        </div>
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
        <ViewBody key={view.id} view={view} title={breakdown.title} tab={tab} />
      </CardContent>
    </Card>
  )
}
