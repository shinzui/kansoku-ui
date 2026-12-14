import { Button } from "@kansoku-ui/ui/components/button"
import { Link, useNavigate } from "@tanstack/react-router"
import { ArrowLeftIcon, CompassIcon, FilterIcon } from "lucide-react"
import { useMemo } from "react"

import { useOpenInExplorer } from "@/features/overview/open-in-explorer"
import { links } from "@/lib/links"
import { RightSidebarContent } from "@/shell/right-sidebar"

import { BreakdownPanel } from "./breakdown-panel"
import { pageViewsQuery, sessionsQuery, WEB_FIGURES } from "./figures"
import { HeadlineStrip } from "./headline-strip"
import { KeyEventTiles } from "./key-events/key-event-tiles"
import { useConversionGoals } from "./key-events/use-key-events"
import { MainChart } from "./main-chart"
import { ReportProvider, type ReportState, useReport } from "./report-context"
import { applyFilters, scopeQuery } from "./scope"
import { type DimensionKind, REPORT_DIMENSIONS, valueLabel } from "./search"
import {
  reportSearchOf,
  type Segment,
  segmentBreakdowns,
  segmentOf,
  type SegmentSearch,
  segmentSelects,
  type ReportTabId,
  TAB_PATHS,
  withFilter,
} from "./segment"

const TAB_LABELS: Record<ReportTabId, string> = {
  web: "Web",
  marketing: "Marketing",
  health: "Health",
}

const TAB_LINKS = {
  web: links.reports,
  marketing: links.reportsMarketing,
  health: links.reportsHealth,
} as const satisfies Record<ReportTabId, unknown>

/** The report with the segment's value as one more filter: what every number on the page uses. */
export function segmentReport(report: ReportState, segment: Segment): ReportState {
  return { ...report, filters: withFilter(report.filters, segment.filter) }
}

/** The right sidebar's account of what a segment of this kind can and cannot show. */
function SegmentExplanation({ kind }: { kind: DimensionKind }) {
  return (
    <div className="flex flex-col gap-2 text-sm" data-testid="segment-explanation">
      <p>
        <strong className="font-medium">This segment</strong> is the report with its value added as
        a filter. A number that cannot honour that filter says so; a breakdown grouped by the
        segment&apos;s own dimension, which would be one row, is left out. Key events are the share
        of the people this segment brought who then reached them, each person credited to their
        first visit in the period; a page segment has none, since a visit is credited to its source,
        not to the pages it viewed.
      </p>
      {kind === "acquisition" ? (
        <p className="text-muted-foreground">
          Page views, visitors and the pages listed are those of the visits from this source, every
          page they viewed, not only the first: kansoku selects each page view by the first page of
          the visit it belongs to.
        </p>
      ) : null}
      {kind === "page" ? (
        <p className="text-muted-foreground">
          kansoku reads a page filter on sessions as their first page, so session numbers are not
          shown for a page. The segment page for the same Entry page shows visits that started
          there.
        </p>
      ) : null}
      {kind === "site" ? (
        <p className="text-muted-foreground" data-testid="segment-site-explanation">
          Page views, visitors and the pages listed are those on this site. Sessions, bounce rate,
          session length and key events count a visit under the site of its first page, so a visit
          that moves to another site of the same application counts toward the first one only. A
          person active on several sites is a visitor of each, so the sites&apos; visitors do not
          add up to the account&apos;s.
        </p>
      ) : null}
    </div>
  )
}

function SegmentBody({ segment }: { segment: Segment }) {
  const outer = useReport()
  const navigate = useNavigate()
  const open = useOpenInExplorer()
  const report = useMemo(() => segmentReport(outer, segment), [outer, segment])
  const { dimension, value } = segment.filter
  const { label, kind } = REPORT_DIMENSIONS[dimension]
  const title = valueLabel(dimension, value)
  const goals = useConversionGoals()
  const breakdowns = useMemo(
    () => segmentBreakdowns(dimension, report.filters, goals),
    [dimension, report.filters, goals],
  )
  const back = TAB_LINKS[segment.tab](outer.search)

  const filterAll = () =>
    void navigate({
      to: TAB_PATHS[segment.tab],
      search: { ...outer.search, filter: withFilter(outer.filters, segment.filter) },
    } as never)
  const explore = () => {
    // A page or a site is counted in page views; anything else in the visits it selects.
    const byPageViews = kind === "page" || kind === "site"
    const population = byPageViews ? "event" : "session"
    const { filters } = applyFilters(population, report.filters)
    const query = byPageViews
      ? pageViewsQuery(report.current, filters, report.grain)
      : sessionsQuery(report.current, filters, report.grain)
    open(scopeQuery(query), "line", `${label}: ${title}`)
  }

  return (
    <ReportProvider value={report}>
      <div className="flex flex-col gap-4" data-testid="segment-page">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <Link
              {...back}
              className="flex w-fit items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:underline"
            >
              <ArrowLeftIcon className="size-3" />
              Back to {TAB_LABELS[segment.tab]}
            </Link>
            <h2 className="text-base font-semibold [overflow-wrap:anywhere]">{title}</h2>
            <p className="text-xs text-muted-foreground" data-testid="segment-subtitle">
              {label} · {segmentSelects(dimension)}
            </p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onPress={filterAll}>
              <FilterIcon />
              Filter all reports
            </Button>
            {/* Explorer cannot express a Meibo team, so it would open a different number. */}
            {report.team === undefined ? (
              <Button size="sm" variant="outline" onPress={explore}>
                <CompassIcon />
                Open in explorer
              </Button>
            ) : null}
          </div>
        </header>
        <HeadlineStrip figures={WEB_FIGURES} />
        {kind === "page" ? null : <KeyEventTiles />}
        <MainChart />
        <section aria-label="Breakdowns" className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {breakdowns.map((breakdown) => (
            <BreakdownPanel key={breakdown.id} breakdown={breakdown} tab={segment.tab} />
          ))}
        </section>
      </div>
      <RightSidebarContent>
        <SegmentExplanation kind={kind} />
      </RightSidebarContent>
    </ReportProvider>
  )
}

/** The page about one value of a report dimension, reached from a row of any Reports table. */
export function SegmentPage({ search }: { search: SegmentSearch }) {
  const segment = useMemo(
    () => segmentOf(search),
    // The segment is its three keys; the rest of the search is the report's.
    // oxlint-disable-next-line react/exhaustive-deps
    [search.dimension, search.value, search.tab],
  )
  if (!segment) {
    return (
      <div className="flex flex-col items-start gap-2" data-testid="segment-missing">
        <p className="text-sm text-muted-foreground">
          This link names no segment. Open one from a row of a Reports table.
        </p>
        <Link
          {...links.reports(reportSearchOf(search))}
          className="text-sm underline underline-offset-2"
        >
          Back to Reports
        </Link>
      </div>
    )
  }
  return <SegmentBody segment={segment} />
}
