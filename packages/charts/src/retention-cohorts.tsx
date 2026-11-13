import type { MetricResult } from "@kansoku-ui/api"
import { Card, CardContent } from "@kansoku-ui/ui/components/card"
import { Chart } from "@tanstack/charts/react"
import { useMemo } from "react"

import {
  retentionAverageDefinition,
  retentionMatrixDefinition,
  retentionMatrixHeight,
} from "./definitions/analysis"
import { formatValue } from "./format"
import type { ChartKindDefinition, KindComponentProps } from "./registry"
import {
  offsetLabel,
  type RetentionPeriodName,
  retentionSentence,
  toRetentionSummary,
} from "./transform/retention"

const WIDTH = 720
const AVERAGE_HEIGHT = 200
const MATRIX_MINIMUM = 240

/**
 * The diagonal hatch that marks a retention cell not yet observable. Defined once in a hidden SVG;
 * a cell paints it by `url(#ks-retention-hatch)`. Its colour follows the muted text colour, so it
 * reads in both themes.
 */
export function RetentionHatch() {
  return (
    <svg aria-hidden width="0" height="0" className="absolute text-muted-foreground">
      <defs>
        <pattern
          id="ks-retention-hatch"
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="6" height="6" fill="currentColor" fillOpacity="0.05" />
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="6"
            stroke="currentColor"
            strokeOpacity="0.35"
            strokeWidth="1.5"
          />
        </pattern>
      </defs>
    </svg>
  )
}

/**
 * The cohort analysis (EP-36): the weighted average curve from period 0 to the latest period any
 * cohort reached, above the triangular cohort table. Two charts in one kind, drawn here so both
 * stay inside the chart package (ADR-3).
 */
export function RetentionCohorts({ result, options }: KindComponentProps) {
  const period = options.retentionPeriod ?? "day"
  const counts = options.retentionValues === "count"
  const average = useMemo(() => retentionAverageDefinition(result, period), [result, period])
  const height = retentionMatrixHeight(result, MATRIX_MINIMUM)
  const matrix = useMemo(
    () => retentionMatrixDefinition(result, WIDTH, height, counts, period),
    [result, height, counts, period],
  )
  return (
    <div className="ks-chart relative flex flex-col gap-4" data-chart-kind="retention-cohorts">
      <RetentionHatch />
      <figure className="flex flex-col gap-1" data-testid="retention-average">
        <figcaption className="text-xs text-muted-foreground">Average retention</figcaption>
        <Chart
          definition={average as never}
          ariaLabel={options.ariaLabel ?? "Average retention by period"}
          height={AVERAGE_HEIGHT}
          initialWidth={WIDTH}
        />
      </figure>
      <figure className="flex flex-col gap-1" data-testid="retention-table">
        <figcaption className="text-xs text-muted-foreground">Cohorts</figcaption>
        <Chart
          definition={matrix as never}
          ariaLabel="Retention by cohort and period"
          ariaDescription="Hatched cells are not yet observable."
          height={height}
          initialWidth={WIDTH}
        />
      </figure>
    </div>
  )
}

function Headline({ label, value, caption }: { label: string; value: string; caption: string }) {
  return (
    <Card size="sm" className="ks-chart" data-testid="retention-headline">
      <CardContent className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="text-2xl font-semibold tabular-nums">{value}</span>
        <span className="text-xs text-muted-foreground">{caption}</span>
      </CardContent>
    </Card>
  )
}

const NEXT: Record<RetentionPeriodName, string> = {
  day: "the next day",
  week: "the next week",
  month: "the next month",
}

const ADJECTIVE: Record<RetentionPeriodName, string> = {
  day: "daily",
  week: "weekly",
  month: "monthly",
}

/**
 * What a cohort analysis leads with: a sentence, then retained at the first period, retained at
 * the latest period any cohort reached, and the people in cohorts.
 */
export function RetentionSummaryCard({
  result,
  period = "day",
}: {
  result: MetricResult
  period?: RetentionPeriodName
}) {
  const summary = useMemo(() => toRetentionSummary(result, period), [result, period])
  const first = summary.first ? offsetLabel(summary.first.offset, period) : offsetLabel(1, period)
  const latest = summary.latest
    ? offsetLabel(summary.latest.offset, period)
    : offsetLabel(1, period)
  return (
    <section className="flex flex-col gap-3" data-testid="retention-summary" aria-label="Summary">
      <p className="rounded-md bg-muted px-3 py-2 text-sm" data-testid="retention-sentence">
        {retentionSentence(summary)}
      </p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Headline
          label={`Retained at ${first}`}
          value={formatValue(summary.first?.ratio ?? null, "ratio")}
          caption={`of people come back ${NEXT[period]}`}
        />
        <Headline
          label={`Retained at ${latest}`}
          value={formatValue(summary.latest?.ratio ?? null, "ratio")}
          caption={`latest ${period} any cohort has reached`}
        />
        <Headline
          label="People in cohorts"
          value={formatValue(summary.people, "count")}
          caption={`${summary.cohorts} ${ADJECTIVE[period]} ${summary.cohorts === 1 ? "cohort" : "cohorts"}`}
        />
      </div>
    </section>
  )
}

/** The retention default: the average curve above the cohort table. */
export const retentionCohortsKind: ChartKindDefinition = {
  id: "retention-cohorts",
  label: "Cohorts",
  family: "behaviour",
  order: { retention: 5 },
  description: "Hatched cells are not yet observable.",
  component: RetentionCohorts,
}
