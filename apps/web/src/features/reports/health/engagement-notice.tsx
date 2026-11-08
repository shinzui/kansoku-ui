import type { MetricQuery } from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import { Tooltip, TooltipTrigger } from "@kansoku-ui/ui/components/tooltip"
import { Link } from "@tanstack/react-router"
import { InfoIcon } from "lucide-react"
import { useMemo } from "react"

import { links } from "@/lib/links"

import { wholeRangeValue } from "../figures"
import { useAnswers } from "../headline-strip"
import { useReport } from "../report-context"
import type { Period } from "../search"

/**
 * Every `client_error` and `web_vital` event in a period, unfiltered: one point, cached and shared
 * by every Reports page for that period. Engagement changes bounce for every filter, so the notice
 * is about the data set, not the filtered view.
 */
export const diagnosticEventsQuery = (period: Period): MetricQuery => ({
  route: "custom",
  events: ["client_error", "web_vital"],
  aggregation: "count",
  ...period,
  timeGrain: "none",
  filters: [],
})

export type EngagementNotice = "none" | "current" | "previous" | "both"

/** Which periods hold diagnostic events; unknown counts (loading, failed) say nothing. */
export function engagementNoticeOf(
  current: number | null | undefined,
  previous: number | null | undefined,
): EngagementNotice {
  const now = (current ?? 0) > 0
  const before = (previous ?? 0) > 0
  if (now && before) return "both"
  if (now) return "current"
  if (before) return "previous"
  return "none"
}

const WHEN: Record<Exclude<EngagementNotice, "none">, string> = {
  both: "This period and the one before include",
  current: "This period includes",
  previous: "The period before includes",
}

/**
 * Until kansoku's IR-13 lands, its session rule counts `client_error` and `web_vital` as
 * engagement: a visit with one page view and such an event is not a bounce. Said beside bounce
 * rate and session length whenever the period or the one before has such events; it never
 * hides or changes a figure, and draws nothing while loading or on a failure.
 */
export function EngagementNotice() {
  const report = useReport()
  const { current: period, previous: before } = report
  const current = useAnswers(useMemo(() => [diagnosticEventsQuery(period)], [period]))
  const previous = useAnswers(useMemo(() => [diagnosticEventsQuery(before)], [before]))
  const notice = engagementNoticeOf(
    current.data ? wholeRangeValue(current.data[0] ?? { metric: "", points: [] }) : null,
    previous.data ? wholeRangeValue(previous.data[0] ?? { metric: "", points: [] }) : null,
  )
  if (notice === "none") return null
  return (
    <div
      className="flex items-start gap-1.5 text-xs text-muted-foreground"
      data-testid="engagement-notice"
      data-period={notice}
    >
      <InfoIcon className="mt-px size-3.5 shrink-0" aria-hidden />
      <p>
        {WHEN[notice]} JavaScript error or web-vital events, which kansoku currently counts as
        engagement: a visit with one page view and such an event is not a bounce, so bounce rate
        reads lower and session length longer. See the{" "}
        <Link {...links.reportsHealth(report.search)} className="underline underline-offset-2">
          Health tab
        </Link>
        .
      </p>
      <TooltipTrigger>
        <Button size="icon-xs" variant="ghost" aria-label="Why this notice">
          <InfoIcon />
        </Button>
        <Tooltip>
          kansoku's improvement request IR-13 asks it to stop counting client_error and web_vital as
          engagement; this notice goes away when it does.
        </Tooltip>
      </TooltipTrigger>
    </div>
  )
}
