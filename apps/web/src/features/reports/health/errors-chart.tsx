import { bucketGrain } from "@kansoku-ui/api"
import { ErrorState, formatValue, MetricChart } from "@kansoku-ui/charts"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useMemo } from "react"

import { useOpenInExplorer } from "@/features/overview/open-in-explorer"

import { OpenInExplorerButton, useAnswers } from "../headline-strip"
import { useReport } from "../report-context"
import { applyFilters, scopeQuery } from "../scope"
import { errorsQuery } from "./errors"

const TITLE = "Errors over time"

/** "61 errors in this period · 31 the period before", from the same sums the Errors tile shows. */
export function errorsSubtitle(current: number | null, previous: number | null): string {
  const now = `${formatValue(current, "count")} errors in this period`
  return previous === null ? now : `${now} · ${formatValue(previous, "count")} the period before`
}

const sum = (values: readonly { value: number }[]) =>
  values.reduce((total, point) => total + point.value, 0)

/** The period's errors per bucket as bars, with the period before behind them. */
export function ErrorsChart() {
  const report = useReport()
  const open = useOpenInExplorer()
  const { filters } = useMemo(() => applyFilters("event", report.filters), [report.filters])
  const { current: period, previous: before, grain } = report
  const query = useMemo(
    () => scopeQuery(errorsQuery(period, filters, grain)),
    [period, filters, grain],
  )
  const earlier = useMemo(
    () => scopeQuery(errorsQuery(before, filters, grain)),
    [before, filters, grain],
  )
  const current = useAnswers(useMemo(() => [query], [query]))
  const previous = useAnswers(
    useMemo(() => (report.canCompare ? [earlier] : []), [earlier, report.canCompare]),
  )
  const result = current.data?.[0] ?? null
  const prior = report.canCompare && !previous.error ? (previous.data?.[0] ?? null) : null

  return (
    <Card data-testid="health-errors-chart" className="min-w-0">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <CardTitle className="text-sm">{TITLE}</CardTitle>
          <p className="text-xs text-muted-foreground" data-testid="health-errors-subtitle">
            {result ? errorsSubtitle(sum(result.points), prior ? sum(prior.points) : null) : " "}
          </p>
        </div>
        <OpenInExplorerButton
          label={`${TITLE} chart`}
          onPress={() => open(query, "column", TITLE)}
        />
      </CardHeader>
      <CardContent>
        {current.error ? (
          <ErrorState error={current.error} />
        ) : result ? (
          <MetricChart
            result={result}
            kind="column"
            grain={bucketGrain(query.timeGrain) ?? report.grain}
            query={query}
            height={240}
            options={{
              fillMissing: "zero",
              valueKind: "count",
              ariaLabel: "Errors in this period",
            }}
          />
        ) : (
          <Skeleton className="h-60 w-full" />
        )}
      </CardContent>
    </Card>
  )
}
