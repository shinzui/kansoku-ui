import type { MetricResult } from "@kansoku-ui/api"
import { ErrorState, formatValue, headlineOf, MetricChart } from "@kansoku-ui/charts"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@kansoku-ui/ui/components/toggle-group"
import { useMemo } from "react"

import { useOpenInExplorer } from "@/features/overview/open-in-explorer"

import { type ReportFigure, WEB_FIGURES, wholeNumber } from "./figures"
import { BlockedNotice, OpenInExplorerButton, useAnswers } from "./headline-strip"
import { useReportNavigate } from "./period-control"
import { useReport } from "./report-context"
import { applyFilters, scopeQuery } from "./scope"
import type { ReportFilter, ReportMeasure } from "./search"

const MEASURES: { id: ReportMeasure; label: string }[] = [
  { id: "visitors", label: "Visitors" },
  { id: "page-views", label: "Page views" },
  { id: "sessions", label: "Sessions" },
]

const figureOf = (measure: ReportMeasure) =>
  WEB_FIGURES.find((figure) => figure.id === measure) as ReportFigure

/** "15K total in this period · 14.2K the period before"; visitors are a daily average. */
function subtitle(
  figure: ReportFigure,
  current: MetricResult | null,
  previous: MetricResult | null,
): string | null {
  if (!current) return null
  const how = figure.id === "visitors" ? "average" : "sum"
  const value = (result: MetricResult) => {
    const reduced = headlineOf(result, { statAggregate: how })
    return formatValue(how === "average" ? wholeNumber(reduced) : reduced, figure.valueKind)
  }
  const reduction = how === "average" ? "daily average" : "total"
  const now = `${value(current)} ${reduction} in this period`
  return previous ? `${now} · ${value(previous)} the period before` : now
}

/**
 * Visitors, unless the filters block it: then the first measure they allow, so a page filtered by
 * a source (or a source's segment page) opens on a chart rather than on a notice. A measure named
 * in the URL is kept even when blocked, and says why.
 */
export function defaultMeasure(filters: readonly ReportFilter[]): ReportMeasure {
  const allowed = MEASURES.find(
    ({ id }) => applyFilters(figureOf(id).population, filters).blocked.length === 0,
  )
  return allowed?.id ?? "visitors"
}

/** One measure over the period, with the period before dashed behind it, aligned by bucket. */
export function MainChart() {
  const report = useReport()
  const navigate = useReportNavigate()
  const open = useOpenInExplorer()
  const measure = report.search.measure ?? defaultMeasure(report.filters)
  const figure = figureOf(measure)
  const { filters, blocked } = useMemo(
    () => applyFilters(figure.population, report.filters),
    [figure, report.filters],
  )
  // The figure's first query is the measure itself, as its tile draws it.
  const { current: period, previous: before, grain } = report
  const query = useMemo(() => {
    const first = figure.queries(period, filters, grain)[0]
    return first && scopeQuery(first)
  }, [figure, period, filters, grain])
  const earlier = useMemo(() => {
    const first = figure.queries(before, filters, grain)[0]
    return first && scopeQuery(first)
  }, [figure, before, filters, grain])
  const current = useAnswers(
    useMemo(() => (blocked.length || !query ? [] : [query]), [blocked, query]),
  )
  const previous = useAnswers(
    useMemo(() => (blocked.length || !earlier ? [] : [earlier]), [blocked, earlier]),
  )
  const result = current.data?.[0] ?? null
  const prior = previous.data?.[0] ?? null
  const label = MEASURES.find((option) => option.id === measure)?.label ?? figure.title

  return (
    <Card data-testid="report-main-chart" className="min-w-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <CardTitle className="text-sm">{label}</CardTitle>
          {blocked.length === 0 ? (
            <p className="text-xs text-muted-foreground" data-testid="report-main-subtitle">
              {subtitle(figure, result, prior) ?? " "}
            </p>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          <ToggleGroup
            aria-label="Measure"
            selectionMode="single"
            disallowEmptySelection
            size="sm"
            variant="outline"
            spacing={0}
            selectedKeys={[measure]}
            onSelectionChange={(keys) => {
              const [next] = [...keys] as ReportMeasure[]
              if (!next || next === measure) return
              navigate((search) => ({
                ...search,
                measure: next === "visitors" ? undefined : next,
              }))
            }}
          >
            {MEASURES.map((option) => (
              <ToggleGroupItem key={option.id} id={option.id} className="text-xs">
                {option.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {blocked.length === 0 && query ? (
            <OpenInExplorerButton
              label={`${label} chart`}
              onPress={() => open(query, "line", label, { compare: true })}
            />
          ) : null}
        </div>
      </CardHeader>
      <CardContent>
        {blocked.length > 0 ? (
          <div className="flex min-h-40 items-center justify-center">
            <BlockedNotice population={figure.population} blocked={blocked} />
          </div>
        ) : current.error ? (
          <ErrorState error={current.error} />
        ) : result ? (
          <MetricChart
            result={result}
            kind="line"
            grain={query?.timeGrain ?? report.grain}
            {...(query ? { query } : {})}
            height={280}
            options={{
              fillMissing: "zero",
              valueKind: figure.valueKind,
              ariaLabel: `${label} in this period and the period before`,
              ...(prior ? { comparison: { result: prior, label: "previous period" } } : {}),
            }}
          />
        ) : (
          <Skeleton className="h-72 w-full" />
        )}
      </CardContent>
    </Card>
  )
}
