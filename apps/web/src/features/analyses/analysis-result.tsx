import { KansokuError, type MetricQuery, type MetricResult, type TimeGrain } from "@kansoku-ui/api"
import {
  type ChartKind,
  type ChartOptions,
  downloadBlob,
  ErrorState,
  MetricChart,
  type SelectedPoint,
  supportedKinds,
  toCsv,
} from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@kansoku-ui/ui/components/toggle-group"
import { DownloadIcon } from "lucide-react"
import { useCallback, useMemo } from "react"

import { useMetricResult } from "@/features/explore"
import { encodePointRef } from "@/features/explore/point-ref"
import { formatDateRange, formatNumber } from "@/lib/format"
import { useRightSheet } from "@/shell/right-sheet"

const LABELS: Partial<Record<ChartKind, string>> = {
  funnel: "Funnel",
  "retention-matrix": "Matrix",
  "retention-curves": "Curves",
  flow: "Flow",
  variants: "Variants",
  table: "Table",
}

/** The answer a builder's query produces: the shared body of every behavioural analysis. */
export function useAnalysis(query: MetricQuery) {
  const { problems, answer } = useMetricResult(query)
  return {
    problems,
    result: problems.length > 0 ? undefined : answer.data,
    error: problems.length > 0 ? null : answer.error,
    isFetching: answer.isFetching,
    run: () => void answer.refetch(),
  }
}

export function RunBar({
  problems,
  isFetching,
  onRun,
}: {
  problems: readonly { field: string; message: string }[]
  isFetching: boolean
  onRun: () => void
}) {
  return (
    <>
      {problems.length > 0 ? (
        <ul className="flex flex-col gap-1" data-testid="query-problems">
          {problems.map((problem) => (
            <li
              key={`${problem.field}:${problem.message}`}
              role="alert"
              className="text-xs text-destructive"
            >
              {problem.message}
            </li>
          ))}
        </ul>
      ) : null}
      <Button size="sm" isDisabled={problems.length > 0 || isFetching} onPress={onRun}>
        {isFetching ? "Running…" : "Run"}
      </Button>
    </>
  )
}

export function AnalysisResult({
  tabId,
  title,
  query,
  analysis,
  kind,
  onKindChange,
  options,
  caption,
  footer,
}: {
  tabId: string
  title: string
  query: MetricQuery
  analysis: {
    problems: readonly unknown[]
    result: MetricResult | undefined
    error: unknown
    isFetching: boolean
    run: () => void
  }
  kind: ChartKind | undefined
  onKindChange: (kind: ChartKind) => void
  options?: ChartOptions
  caption?: React.ReactNode
  footer?: React.ReactNode
}) {
  const { open } = useRightSheet()
  const { result, error, isFetching, problems, run } = analysis
  const kinds = useMemo(() => (result ? supportedKinds(result, query) : []), [result, query])
  const current = kind && kinds.includes(kind) ? kind : (kinds[0] ?? "table")
  const onPointSelect = useCallback(
    (point: SelectedPoint) =>
      open({ kind: "point", ref: encodePointRef(tabId, point.seriesKey, point.bucket) }),
    [open, tabId],
  )
  return (
    <div className="flex min-h-0 flex-col gap-3 p-4" data-testid="result-panel">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col">
          <h2 className="text-sm font-medium">{title}</h2>
          <p className="text-xs text-muted-foreground" data-testid="result-summary">
            {formatDateRange(query.from, query.to)}
            {result
              ? ` · ${formatNumber(result.points.length, { compact: false })} ${result.points.length === 1 ? "point" : "points"}`
              : ""}
            {isFetching ? " · loading" : ""}
          </p>
        </div>
        {result ? (
          <Button
            size="xs"
            variant="outline"
            onPress={() =>
              downloadBlob(new Blob([toCsv(result)], { type: "text/csv" }), `${result.metric}.csv`)
            }
          >
            <DownloadIcon /> Download CSV
          </Button>
        ) : null}
      </header>
      {result && kinds.length > 1 ? (
        <ToggleGroup
          aria-label="Chart kind"
          selectionMode="single"
          disallowEmptySelection
          size="sm"
          variant="outline"
          spacing={1}
          selectedKeys={[current]}
          onSelectionChange={(keys) => {
            const [next] = [...keys]
            if (next) onKindChange(next as ChartKind)
          }}
        >
          {kinds.map((candidate) => (
            <ToggleGroupItem key={candidate} id={candidate} className="text-xs">
              {LABELS[candidate] ?? candidate}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : null}
      {caption}
      {error ? (
        <div className="flex flex-col items-start gap-2">
          <ErrorState error={error} />
          {error instanceof KansokuError && error.retryable ? (
            <Button size="xs" variant="outline" onPress={run}>
              Retry
            </Button>
          ) : null}
        </div>
      ) : problems.length > 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="query-blocked">
          Fix the query in the options panel to run it.
        </p>
      ) : result ? (
        <MetricChart
          result={result}
          kind={current}
          grain={(query.timeGrain ?? "day") as TimeGrain}
          {...(options ? { options } : {})}
          onPointSelect={onPointSelect}
        />
      ) : (
        <Skeleton className="h-80 w-full" data-testid="result-loading" />
      )}
      {result && current !== "table" ? footer : null}
    </div>
  )
}
