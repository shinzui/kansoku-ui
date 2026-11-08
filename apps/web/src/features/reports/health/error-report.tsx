import { Card, CardContent } from "@kansoku-ui/ui/components/card"
import { CircleCheckIcon, InfoIcon } from "lucide-react"
import { useMemo } from "react"

import { BreakdownPanel } from "../breakdown-panel"
import { HeadlineStrip, useAnswers } from "../headline-strip"
import { figureQueries, useReport } from "../report-context"
import { ERROR_BREAKDOWNS, ERROR_FIGURES, errorReportState } from "./errors"
import { ErrorsChart } from "./errors-chart"

const ERRORS = ERROR_FIGURES[0] as (typeof ERROR_FIGURES)[number]

/** The Errors headline of one period, from the same cached answers its tile reads. */
function useErrorsHeadline(which: "current" | "previous"): number | null | undefined {
  const report = useReport()
  const answers = useAnswers(
    useMemo(
      () =>
        which === "previous" && !report.canCompare
          ? []
          : figureQueries(ERRORS, report[which], report),
      [report, which],
    ),
  )
  if (answers.error) return null
  if (which === "previous" && !report.canCompare) return undefined
  return answers.data ? (ERRORS.combine(answers.data).headline ?? 0) : undefined
}

function NoErrorsReported({ filtered, partial = false }: { filtered: boolean; partial?: boolean }) {
  return (
    <Card data-testid="health-no-errors">
      <CardContent className="flex items-start gap-3 text-sm">
        <InfoIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
        <div className="flex flex-col gap-1">
          <p className="font-medium">
            No errors reported{partial ? " so far in this period" : ""}
            {filtered ? " with these filters" : ""}
          </p>
          <p className="text-muted-foreground">
            kansoku records JavaScript errors only from sites that turn on capture in the browser
            SDK, <code>kansoku-js</code> 0.1.0 or later, with{" "}
            <code>autocapture: {"{ clientErrors: true }"}</code>. A site with capture on and no
            errors{" "}
            {partial
              ? "reported so far looks like this too."
              : "in this period or the one before looks like this too."}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}

function ClearPeriod() {
  return (
    <Card data-testid="health-clear">
      <CardContent className="flex items-center gap-2 text-sm">
        <CircleCheckIcon className="size-4 text-muted-foreground" aria-hidden />
        No JavaScript errors in this period.
      </CardContent>
    </Card>
  )
}

/** The JavaScript error report: tiles, then errors over time, then where and which errors. */
export function ErrorReport() {
  const report = useReport()
  const state = errorReportState(
    useErrorsHeadline("current"),
    useErrorsHeadline("previous"),
    report.isPartial,
  )
  return (
    <section aria-label="JavaScript errors" className="flex flex-col gap-3">
      <h3 className="text-sm font-medium">JavaScript errors</h3>
      <HeadlineStrip figures={ERROR_FIGURES} label="Error numbers" />
      {state === "never" || state === "so-far" ? (
        <NoErrorsReported filtered={report.filters.length > 0} partial={report.isPartial} />
      ) : state === "clear" ? (
        <ClearPeriod />
      ) : state === "errors" ? (
        <>
          <ErrorsChart />
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            {ERROR_BREAKDOWNS.map((breakdown) => (
              <BreakdownPanel key={breakdown.id} breakdown={breakdown} tab="health" />
            ))}
          </div>
        </>
      ) : null}
    </section>
  )
}
