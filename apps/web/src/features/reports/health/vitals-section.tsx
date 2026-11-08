import { Card, CardContent } from "@kansoku-ui/ui/components/card"
import { InfoIcon } from "lucide-react"
import { useMemo } from "react"

import { BreakdownPanel } from "../breakdown-panel"
import { wholeRangeValue } from "../figures"
import { HeadlineStrip, useAnswers } from "../headline-strip"
import { useReport } from "../report-context"
import { applyFilters, scopeQuery } from "../scope"
import { allVitalSamplesQuery, SLOWEST_PAGES, VITAL_FIGURES } from "./vitals"

/** Whether the period has any web-vital sample under the report's filters; undefined while unknown. */
function useHasSamples(): boolean | undefined {
  const report = useReport()
  const { current: period, filters: reportFilters } = report
  const queries = useMemo(() => {
    const { filters } = applyFilters("event", reportFilters)
    return [scopeQuery(allVitalSamplesQuery(period, filters))]
  }, [period, reportFilters])
  const answers = useAnswers(queries)
  if (answers.error) return true // A failure is the tiles' to show, not a reason to hide them.
  if (!answers.data) return undefined
  return (wholeRangeValue(answers.data[0] ?? { metric: "", points: [] }) ?? 0) > 0
}

function NoVitalSamples({ filtered, partial }: { filtered: boolean; partial: boolean }) {
  return (
    <Card data-testid="health-no-vitals">
      <CardContent className="flex items-start gap-3 text-sm">
        <InfoIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="flex flex-col gap-1">
          <p className="font-medium">
            No web-vital samples{partial ? " so far" : ""} in this period
            {filtered ? " with these filters" : ""}
          </p>
          <p className="text-muted-foreground">
            A site sends Core Web Vitals once it sets{" "}
            <code>autocapture: {"{ webVitals: true }"}</code> in the browser SDK,{" "}
            <code>kansoku-js</code> 0.1.0 or later: one sample per vital per page view.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * Core Web Vitals: each vital's p75 over the period, rated by Google's boundaries, and the pages
 * slowest to load. Every percentile is kansoku's exact answer (ADR-11).
 */
export function VitalsSection() {
  const report = useReport()
  const hasSamples = useHasSamples()
  return (
    <section aria-label="Core Web Vitals" className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">Core Web Vitals</h3>
      {hasSamples === false ? (
        <NoVitalSamples filtered={report.filters.length > 0} partial={report.isPartial} />
      ) : (
        <>
          <HeadlineStrip figures={VITAL_FIGURES} label="Core Web Vitals numbers" />
          <BreakdownPanel breakdown={SLOWEST_PAGES} tab="health" />
        </>
      )}
    </section>
  )
}
