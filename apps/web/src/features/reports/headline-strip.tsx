import type { MetricQuery, MetricResult } from "@kansoku-ui/api"
import { ErrorState, StatTile } from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { Card, CardContent } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { Tooltip, TooltipTrigger } from "@kansoku-ui/ui/components/tooltip"
import { useQueries } from "@tanstack/react-query"
import { CompassIcon, InfoIcon } from "lucide-react"
import { Fragment, useMemo } from "react"

import { useOpenInExplorer } from "@/features/overview/open-in-explorer"
import { useConnection } from "@/lib/connection"

import type { ReportFigure } from "./figures"
import { figureQueries, reportMetricQuery, useReport } from "./report-context"
import { applyFilters, blockedReason, type Population, scopeQuery } from "./scope"
import { REPORT_DIMENSIONS, type ReportFilter } from "./search"

export function OpenInExplorerButton({ label, onPress }: { label: string; onPress: () => void }) {
  // Explorer cannot express a Meibo team, so it would open a different number than the one shown.
  const { team } = useReport()
  if (team !== undefined) return null
  return (
    <Button
      size="icon-xs"
      variant="ghost"
      aria-label={`Open ${label} in explorer`}
      onPress={onPress}
    >
      <CompassIcon />
    </Button>
  )
}

/** "Not available with a Channel filter", and why in a tooltip, where a number would be. */
export function BlockedNotice({
  population,
  blocked,
}: {
  population: Population
  blocked: readonly ReportFilter[]
}) {
  const labels = [...new Set(blocked.map((filter) => REPORT_DIMENSIONS[filter.dimension].label))]
  const reason = blocked[0] ? blockedReason(population, blocked[0]) : ""
  return (
    <div className="flex items-start gap-1 text-sm text-muted-foreground">
      <span>Not available with a {labels.join(" or ")} filter</span>
      <TooltipTrigger>
        <Button size="icon-xs" variant="ghost" aria-label={`Why: ${reason}`}>
          <InfoIcon />
        </Button>
        <Tooltip>{reason}</Tooltip>
      </TooltipTrigger>
    </div>
  )
}

/** `user_<wbr>registered`: an event name wraps at its words before it breaks anywhere. */
function breakAtUnderscores(text: string) {
  return text.split("_").map((part, index, parts) => (
    // oxlint-disable-next-line react/no-array-index-key -- the parts of one fixed string
    <Fragment key={index}>
      {part}
      {index < parts.length - 1 ? (
        <>
          _<wbr />
        </>
      ) : null}
    </Fragment>
  ))
}

export interface Answers {
  error: Error | null
  data: MetricResult[] | null
}

// Module scope keeps it stable, so the combined value only changes when an answer does.
const combineAnswers = (
  results: readonly { error: Error | null; data: MetricResult | undefined }[],
): Answers => ({
  error: results.find((result) => result.error)?.error ?? null,
  data: results.every((result) => result.data)
    ? results.map((result) => result.data as MetricResult)
    : null,
})

/** The answers of several queries: the first error, or all the data once every one has arrived. */
export function useAnswers(queries: readonly MetricQuery[]): Answers {
  const { active } = useConnection()
  const { team } = useReport()
  return useQueries({
    queries: queries.map((query) => reportMetricQuery(active.id, query, team)),
    combine: combineAnswers,
  })
}

function FigureTile({ figure }: { figure: ReportFigure }) {
  const report = useReport()
  const open = useOpenInExplorer()
  const { filters, blocked } = useMemo(
    () => applyFilters(figure.population, report.filters),
    [figure, report.filters],
  )
  const current = useAnswers(
    useMemo(() => figureQueries(figure, report.current, report), [figure, report]),
  )
  const previous = useAnswers(
    useMemo(
      () => (report.canCompare ? figureQueries(figure, report.previous, report) : []),
      [figure, report],
    ),
  )
  const now = useMemo(
    () => (current.data ? figure.combine(current.data) : null),
    [figure, current.data],
  )
  const before = useMemo(
    () =>
      report.canCompare && previous.data && !previous.error ? figure.combine(previous.data) : null,
    [figure, previous.data, previous.error, report.canCompare],
  )
  const text = figure.note ? `${figure.title} · ${figure.note}` : figure.title
  const Icon = figure.icon
  // Event names have no spaces, so they may break anywhere rather than run under the button.
  const title = Icon ? (
    <span className="[overflow-wrap:anywhere]">
      <Icon className="mr-1 inline size-3 align-[-2px]" aria-hidden />
      {figure.iconLabel ? <span className="sr-only">{figure.iconLabel}:</span> : null}
      {breakAtUnderscores(text)}
    </span>
  ) : (
    text
  )

  let body
  if (blocked.length > 0) {
    body = (
      <Card size="sm" data-testid="report-tile-blocked">
        <CardContent className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">{title}</span>
          <BlockedNotice population={figure.population} blocked={blocked} />
        </CardContent>
      </Card>
    )
  } else if (current.error) {
    body = (
      <Card size="sm">
        <CardContent className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">{title}</span>
          <ErrorState error={current.error} />
        </CardContent>
      </Card>
    )
  } else if (now) {
    body = (
      <StatTile
        result={now.series}
        title={title}
        caption={now.caption}
        options={{
          valueKind: figure.valueKind,
          ariaLabel: `${figure.title} trend`,
          statHeadline: { current: now.headline, previous: before?.headline ?? null },
          ...(before ? { comparison: { result: before.series, label: "previous period" } } : {}),
        }}
      />
    )
  } else {
    body = <Skeleton className="h-32 w-full" />
  }

  return (
    <div
      // The title leaves room for the explorer button in the corner.
      className="relative min-w-0 [&_[data-slot=card-content]>span:first-child]:pr-6"
      data-testid={`report-tile-${figure.id}`}
    >
      {body}
      {blocked.length === 0 ? (
        <div className="absolute top-2 right-2">
          <OpenInExplorerButton
            label={figure.title}
            onPress={() =>
              open(
                scopeQuery(figure.explore(report.current, filters, report.grain)),
                "line",
                figure.title,
              )
            }
          />
        </div>
      ) : null}
    </div>
  )
}

/** A row of headline figures for the report's period, each against the period before. */
export function HeadlineStrip({
  figures,
  label = "Headline numbers",
}: {
  figures: readonly ReportFigure[]
  label?: string
}) {
  return (
    <section aria-label={label} className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      {figures.map((figure) => (
        <FigureTile key={figure.id} figure={figure} />
      ))}
    </section>
  )
}
