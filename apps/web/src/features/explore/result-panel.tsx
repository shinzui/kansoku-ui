import type { MetricQuery, MetricResult, TimeGrain } from "@kansoku-ui/api"
import {
  bucketGrain,
  isPercentileQuery,
  KansokuError,
  percentileLabel,
  toSearch,
} from "@kansoku-ui/api"
import {
  type ChartKind,
  COHORT_PART_KEY,
  chartKind,
  DEFAULT_TOP_N,
  ErrorState,
  kindRequirements,
  METRIC_PART_KEY,
  MetricChart,
  partKeyOf,
  reductionLabel,
  type SelectedPoint,
  downloadBlob,
  serializeSvg,
  supportedKinds,
  toCsv,
  toPng,
} from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@kansoku-ui/ui/components/dropdown-menu"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { Switch } from "@kansoku-ui/ui/components/switch"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { DownloadIcon, EllipsisIcon } from "lucide-react"
import { useMemo, useRef } from "react"

import { useConnection } from "@/lib/connection"
import { formatDateRange, formatDay, formatNumber } from "@/lib/format"
import { links } from "@/lib/links"
import { metricQuery } from "@/lib/queries"
import type { Tab } from "@/shell/tabs/registry"
import { duplicateTab, openTab } from "@/shell/tabs/store"

import { activeComposition, type PartQuery } from "./composition"
import { KindPicker } from "./kind-picker"
import { DEFINABLE_ROUTES, isCoveredRoute, routeCapabilities, valueKindFor } from "./routes"
import type { MetricTabState } from "./search"
import { previousPeriod } from "./use-metric-result"

function currentKindOf(state: MetricTabState, kinds: readonly ChartKind[]): ChartKind {
  return state.kind && kinds.includes(state.kind) ? state.kind : (kinds[0] ?? "table")
}

/** The kinds this tab's answer can draw and the one it does, for the result and options panels. */
export function useTabKinds(
  state: MetricTabState,
  query: MetricQuery,
  result: MetricResult | undefined,
) {
  const canCompare = activeComposition(state) === null
  const kinds = useMemo(
    () => (result ? supportedKinds(result, query, { canCompare }) : []),
    [result, query, canCompare],
  )
  return { canCompare, kinds, kind: currentKindOf(state, kinds) }
}

function measureOf(state: MetricTabState): string | undefined {
  return state.route === "sessions" || state.route === "acquisition" ? state.measure : undefined
}

function Toolbar({
  tab,
  state,
  query,
  result,
  kind,
  chartHost,
}: {
  tab: Tab
  state: MetricTabState
  query: MetricQuery
  result: MetricResult
  kind: ChartKind
  chartHost: React.RefObject<HTMLDivElement | null>
}) {
  const navigate = useNavigate()
  const drawn = kind !== "table" && kind !== "stat"
  const download = async (format: string) => {
    if (format === "csv") {
      downloadBlob(new Blob([toCsv(result)], { type: "text/csv" }), `${result.metric}.csv`)
      return
    }
    const element = chartHost.current
    if (!element) return
    const size = { width: 1200, height: 675 }
    if (format === "svg") {
      const svg = serializeSvg(element, size)
      downloadBlob(new Blob([svg], { type: "image/svg+xml" }), `${result.metric}.svg`)
    } else {
      downloadBlob(await toPng(element, size), `${result.metric}.png`)
    }
  }
  return (
    <div className="flex items-center gap-1">
      <DropdownMenuTrigger>
        <Button size="xs" variant="outline" aria-label="Download">
          <DownloadIcon /> Download
        </Button>
        <DropdownMenu
          className="w-auto"
          aria-label="Download"
          onAction={(format) => void download(String(format))}
        >
          <DropdownMenuItem id="csv">Download CSV</DropdownMenuItem>
          <DropdownMenuItem id="svg" isDisabled={!drawn}>
            Download SVG
          </DropdownMenuItem>
          <DropdownMenuItem id="png" isDisabled={!drawn}>
            Download PNG
          </DropdownMenuItem>
        </DropdownMenu>
      </DropdownMenuTrigger>
      <DropdownMenuTrigger>
        <Button size="icon-xs" variant="outline" aria-label="More actions">
          <EllipsisIcon />
        </Button>
        <DropdownMenu
          className="w-auto"
          aria-label="More actions"
          onAction={(action) => {
            if (action === "new-tab") {
              void navigate(links.explore(openTab("metric", state, tab.title)))
            } else if (action === "duplicate") {
              const copy = duplicateTab(tab.id)
              if (copy) void navigate(links.explore(copy))
            } else if (action === "save") {
              void navigate(links.definitionNew(JSON.stringify(toSearch(query))))
            }
          }}
        >
          <DropdownMenuItem id="new-tab">Open in new tab</DropdownMenuItem>
          <DropdownMenuItem id="duplicate">Duplicate</DropdownMenuItem>
          <DropdownMenuItem id="save" isDisabled={!DEFINABLE_ROUTES.has(query.route)}>
            Save as metric definition
          </DropdownMenuItem>
        </DropdownMenu>
      </DropdownMenuTrigger>
    </div>
  )
}

export function ResultPanel({
  tab,
  state,
  query,
  result,
  parts,
  failures,
  isFetching,
  isBlocked,
  onRetry,
  onChange,
  onPointSelect,
  actions,
}: {
  tab: Tab
  state: MetricTabState
  query: MetricQuery
  result: MetricResult | undefined
  /** The answers behind the chart: one, unless a composition is in effect. */
  parts: readonly PartQuery[]
  /** The parts that failed, named when the chart has several. */
  failures: readonly { label: string; error: unknown }[]
  isFetching: boolean
  /** An invalid query: nothing was sent, and the panel explains the problem. */
  isBlocked: boolean
  onRetry: () => void
  onChange: (state: MetricTabState) => void
  onPointSelect: (point: SelectedPoint) => void
  /** Header actions before the toolbar, such as saving the analysis to Insights. */
  actions?: React.ReactNode
}) {
  const { active } = useConnection()
  const chartHost = useRef<HTMLDivElement | null>(null)
  const { canCompare, kinds, kind } = useTabKinds(state, query, result)
  const kindNeedsPrevious =
    result !== undefined &&
    kindRequirements(kind, { result, query, canCompare }).comparison === true
  const wantsPrevious = canCompare && (state.compare === true || kindNeedsPrevious)
  const previous = useMemo(() => previousPeriod(query), [query])
  const comparison = useQuery({
    ...metricQuery(active.id, previous),
    enabled: wantsPrevious && !isBlocked,
  })
  const route = isCoveredRoute(state.route) ? state.route : "events"
  const label = queryLabel(query, routeCapabilities[route].label)
  const grain = bucketGrain(query.timeGrain)
  const percentileNote = percentileNotice(query)

  const comparesCohorts = result !== undefined && partKeyOf(result) === COHORT_PART_KEY
  const comparesMetrics = result !== undefined && partKeyOf(result) === METRIC_PART_KEY
  const partMeta = useMemo(
    () =>
      comparesMetrics
        ? Object.fromEntries(
            parts.map((part) => [
              part.label,
              {
                valueKind: part.valueKind,
                reduction: part.reduction,
                axisLabel: `${part.label} (${reductionLabel(part.reduction, bucketGrain(part.query.timeGrain))})`,
              },
            ]),
          )
        : undefined,
    [comparesMetrics, parts],
  )
  const options = useMemo(
    () => ({
      valueKind: valueKindFor(route, measureOf(state)),
      topN:
        routeCapabilities[route].measureStructured || (comparesCohorts && !query.groupBy)
          ? null
          : (state.top ?? chartKind(kind).defaultTopN ?? DEFAULT_TOP_N),
      ...(routeCapabilities[route].seriesKinds
        ? { seriesKinds: routeCapabilities[route].seriesKinds }
        : {}),
      ...(partMeta ? { partMeta } : {}),
      ...(state.labels ? { dataLabels: true } : {}),
      ...(state.cum ? { cumulative: true } : state.ma ? { movingAverage: state.ma } : {}),
      ...(state.lines ? { referenceLines: state.lines } : {}),
      ...(state.bands ? { bands: state.bands } : {}),
      ...(state.notes ? { annotations: state.notes } : {}),
      ...(state.points ? { points: true } : {}),
      ...(state.hidden ? { hiddenSeries: state.hidden } : {}),
      ...(state.facet ? { facet: true } : {}),
      ...(wantsPrevious && comparison.data
        ? { comparison: { result: comparison.data, label: "previous period" } }
        : {}),
    }),
    [route, kind, state, wantsPrevious, comparison.data, comparesCohorts, query.groupBy, partMeta],
  )

  return (
    <div className="flex min-h-0 flex-col gap-3 p-4" data-testid="result-panel">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col">
          <h2 className="text-sm font-medium">{label}</h2>
          <p className="text-xs text-muted-foreground" data-testid="result-summary">
            {formatDateRange(state.from, state.to)}
            {result
              ? ` · ${formatNumber(result.points.length, { compact: false })} ${result.points.length === 1 ? "point" : "points"}`
              : ""}
            {isFetching ? " · loading" : ""}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {actions}
          {result ? (
            <Toolbar
              tab={tab}
              state={state}
              query={query}
              result={result}
              kind={kind}
              chartHost={chartHost}
            />
          ) : null}
        </div>
      </header>
      {result && kinds.length > 1 ? (
        <div className="flex flex-wrap items-center gap-3">
          <KindPicker
            kinds={kinds}
            value={kind}
            onChange={(next) => onChange({ ...state, kind: next })}
          />
          {chartKind(kind).facet && kinds.includes("column-stacked") ? (
            <Switch
              size="sm"
              className="text-xs"
              isSelected={state.facet === true}
              onChange={(facet) => onChange({ ...state, facet })}
            >
              Small multiples
            </Switch>
          ) : null}
          <Switch
            size="sm"
            className="text-xs"
            isSelected={state.compare === true && canCompare}
            isDisabled={!canCompare}
            onChange={(compare) => onChange({ ...state, compare })}
          >
            Compare with previous period
          </Switch>
        </div>
      ) : null}
      {failures.length > 0 ? (
        <div className="flex flex-col items-start gap-2">
          {failures.map((failure, index) => (
            <div
              key={`${index}:${failure.label}`}
              className="flex flex-col gap-1"
              data-testid="part-failure"
            >
              {failure.label ? <span className="text-xs font-medium">{failure.label}</span> : null}
              <ErrorStateFor error={failure.error} />
            </div>
          ))}
          {failures.some(({ error }) => error instanceof KansokuError && error.retryable) ? (
            <Button size="xs" variant="outline" onPress={onRetry}>
              Retry
            </Button>
          ) : null}
        </div>
      ) : isBlocked ? (
        <p className="text-sm text-muted-foreground" data-testid="query-blocked">
          Fix the query in the options panel to run it.
        </p>
      ) : result ? (
        <div ref={chartHost} className="min-w-0">
          <MetricChart
            result={result}
            kind={kind}
            options={options}
            query={query}
            {...(grain ? { grain } : {})}
            onBrush={({ from, to }) => {
              const next = rangeFromBrush(from, to)
              const stepped = stepGrainDown(grain, next)
              onChange({
                ...state,
                ...next,
                ...(stepped ? { timeGrain: stepped } : {}),
              } as MetricTabState)
              if (stepped) toast(`Showing ${stepped} grain for this shorter range`)
            }}
            onPointSelect={onPointSelect}
            onHiddenSeriesChange={(hidden) => onChange({ ...state, hidden })}
          />
          {percentileNote ? (
            <p className="mt-2 text-xs text-muted-foreground" data-testid="percentile-notice">
              {percentileNote}
            </p>
          ) : null}
          {comparesCohorts ? (
            <p className="mt-2 text-xs text-muted-foreground" data-testid="cohort-anchor">
              Cohort membership as of {formatDay(state.to)}; each bucket shows those members'
              activity.
            </p>
          ) : null}
        </div>
      ) : (
        <Skeleton className="h-80 w-full" data-testid="result-loading" />
      )}
    </div>
  )
}

/** "Custom · p75 of value" for an ad-hoc percentile; the route's name otherwise. */
export function queryLabel(query: MetricQuery, routeLabel: string): string {
  if (query.route === "sessions" && query.containsEvent?.length) {
    return `${routeLabel} · containing ${query.containsEvent.join(" or ")}`
  }
  if (query.route !== "custom" || !isPercentileQuery(query) || query.quantile === undefined) {
    return routeLabel
  }
  return `${routeLabel} · ${percentileLabel(query.quantile)} of ${query.property ?? "a property"}`
}

/**
 * ADR-11: a bucketed percentile is one per bucket. A number the chart shows for the whole range
 * (a stat, a bar per group) is the labelled average of those, never the range's percentile.
 */
export function percentileNotice(query: MetricQuery): string | null {
  const grain = bucketGrain(query.timeGrain ?? "day")
  if (query.route !== "custom" || !isPercentileQuery(query) || query.quantile === undefined) {
    return null
  }
  if (!grain) return null
  const name = percentileLabel(query.quantile)
  return `Each point is a ${name} of that ${grain}'s samples. A number shown for the whole range is their average, not the range's ${name}; choose Whole range for the exact value.`
}

function ErrorStateFor({ error }: { error: unknown }) {
  return <ErrorState error={error} />
}

const DAY_MS = 86_400_000

/** A brush's instants as a query's day-aligned half-open range. */
export function rangeFromBrush(from: Date, to: Date): { from: string; to: string } {
  const dayOf = (date: Date) => date.toISOString().slice(0, 10)
  const start = dayOf(from)
  const endsOnBoundary = to.getTime() % DAY_MS === 0
  const end = dayOf(endsOnBoundary ? to : new Date(to.getTime() + DAY_MS))
  return { from: start, to: end }
}

const GRAIN_DAYS: Partial<Record<TimeGrain, number>> = { week: 7, month: 28 }

/** A range shorter than one bucket says nothing at that grain, so the grain steps down. */
export function stepGrainDown(
  grain: TimeGrain | undefined,
  range: { from: string; to: string },
): TimeGrain | null {
  const days = (Date.parse(range.to) - Date.parse(range.from)) / DAY_MS
  const needed = grain ? GRAIN_DAYS[grain] : undefined
  if (needed === undefined || days > needed) return null
  return grain === "month" && days > 7 ? "week" : "day"
}
