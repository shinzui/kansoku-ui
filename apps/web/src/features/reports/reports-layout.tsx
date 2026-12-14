import type { CalendarDate } from "@internationalized/date"
import { Link, useLocation } from "@tanstack/react-router"
import { cn } from "cn"
import { type ReactNode, useMemo } from "react"

import { useConnection } from "@/lib/connection"
import { formatDateRange } from "@/lib/format"
import { RightSidebarContent } from "@/shell/right-sidebar"

import { FilterChips } from "./filter-chips"
import { PeriodControl } from "./period-control"
import { ReportProvider, resolveReport, useReport } from "./report-context"
import { reportPeriodPolicy, type ReportSearch } from "./search"
import { TeamSelect } from "./team-filter"

export interface ReportTab {
  id: string
  label: string
  /** The tab's route; each tab is a URL, and switching keeps the period and filters. */
  to: string
  description: string
}

/** In display order. Later plans append their tab here and add its route under `/reports`. */
export const REPORT_TABS: ReportTab[] = [
  {
    id: "web",
    label: "Web",
    to: "/reports",
    description:
      "How much traffic the site received, and which pages, places and devices it came from.",
  },
  {
    id: "marketing",
    label: "Marketing",
    to: "/reports/marketing",
    description: "Where visits come from, and how visits from each source behave.",
  },
  {
    id: "health",
    label: "Health",
    to: "/reports/health",
    description:
      "Whether the site is broken or slow: JavaScript errors visitors' browsers reported, and Core Web Vitals.",
  },
]

/** The segment page is not a tab: no tab is current on it, and its own header says what it is. */
const SEGMENT_PAGE: ReportTab = {
  id: "segment",
  label: "Segment",
  to: "/reports/segment",
  description: "Everything the report can say about one source, page, place or device.",
}

function tabOf(pathname: string): ReportTab {
  const path = pathname.replace(/\/$/, "")
  if (path === SEGMENT_PAGE.to) return SEGMENT_PAGE
  return REPORT_TABS.find((tab) => tab.to === path) ?? (REPORT_TABS[0] as ReportTab)
}

/** A tab keeps the period, filters and measure, and drops a segment page's own keys. */
const keepReport = ({ from, to, filter, measure, team }: ReportSearch): ReportSearch => ({
  from,
  to,
  filter,
  measure,
  team,
})

function TabBar({ active }: { active: ReportTab }) {
  return (
    <nav aria-label="Report tabs" className="flex gap-1 border-b border-border">
      {REPORT_TABS.map((tab) => (
        <Link
          key={tab.id}
          to={tab.to as never}
          search={keepReport as never}
          // Exact, or Web ("/reports") would be current on every page under it.
          activeOptions={{ exact: true, includeSearch: false }}
          aria-current={tab.id === active.id ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 border-transparent px-3 py-1.5 text-sm font-medium text-foreground/60 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50",
            tab.id === active.id && "border-foreground text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  )
}

/** A requested partial range stays in the URL while this destination explains its effective dates. */
function periodNotice(report: ReturnType<typeof resolveReport>): string | undefined {
  if (report.closedDayAdjustment) {
    return report.notice === "invalid"
      ? "This report requires complete UTC days. The requested range has no complete days, so it shows the last 30 complete days."
      : `This report requires complete UTC days. The range ends at ${report.today} at 00:00 UTC and spans at most 366 days.`
  }
  if (report.notice === "invalid") {
    return "The period in this link is not a valid range, so the report shows the last 30 complete days."
  }
  if (report.notice === "clamped") {
    const end = report.policy === "include-today" ? report.today.add({ days: 1 }) : report.today
    return `The period in this link was shortened to end no later than ${end} at 00:00 UTC and span at most 366 days.`
  }
}

function PartialPeriodNote() {
  const report = useReport()
  return (
    <p className="text-xs text-muted-foreground" data-testid="report-partial-note">
      Today’s UTC day runs from {report.today.toString()} at 00:00 UTC to{" "}
      {report.today.add({ days: 1 }).toString()} at 00:00 UTC. Data is incomplete. Period
      comparisons are unavailable until the period closes.
    </p>
  )
}

function Explanation() {
  const report = useReport()
  return (
    <div className="flex flex-col gap-2 text-sm" data-testid="reports-explanation">
      {report.isPartial ? (
        <PartialPeriodNote />
      ) : (
        <p>
          Every number covers complete UTC days of the chosen period and is compared with the period
          of the same length just before it.
        </p>
      )}
      <p>
        <strong className="font-medium">Visitors</strong> are unique people who viewed a page, each
        counted once over the whole period however many days they came back; the sparkline shows
        them per day. A table&apos;s Visitors column counts them the same way per row, so a person
        who used two browsers is in both rows.
      </p>
      <p>
        <strong className="font-medium">Sessions</strong> are visits that started in the period.{" "}
        <strong className="font-medium">Bounce rate</strong> is the share of sessions with one page
        view and no engagement event; it and session length are exact over the period, weighted by
        each day&apos;s sessions. JavaScript error and web-vital events are not engagement, so a
        visit with one page view and such events is still a bounce; session length runs from a
        session&apos;s first event to its last, those events included.
      </p>
      <p>
        <strong className="font-medium">Key events</strong> are events marked from their page in the
        event catalog. Each tile is the share of the period&apos;s visitors who did the event, exact
        over the period; <strong className="font-medium">Converted</strong> is the share who reached
        any conversion goal. Under a filter, a key event is the share of the people whose first
        visit in the period the filter selects (from this source, on this device) who did the event
        afterwards, even from a server; a page filter does not apply to them.
      </p>
      <p>
        In the Marketing tables, <strong className="font-medium">Converted</strong> counts the
        people who reached a conversion goal, each credited once to the source of their first visit
        in the period, even when the conversion came later or from a server;{" "}
        <strong className="font-medium">Conversion rate</strong> is their share of the people whose
        first visit came from that source.
      </p>
      <p>
        On the Health tab, <strong className="font-medium">errors</strong> are the{" "}
        <code>client_error</code> events kansoku received from sites that turned on error capture in
        the browser SDK, each counted once; <strong className="font-medium">people</strong> are each
        counted once over the period;{" "}
        <strong className="font-medium">sessions with an error</strong> are the share of the
        period&apos;s visits in which at least one was reported.{" "}
        <strong className="font-medium">Core Web Vitals</strong> are each vital&apos;s 75th
        percentile over the period, exact rather than an average of days, rated by Google&apos;s
        published boundaries. Bots are left out of every Health number.
      </p>
      <p className="text-muted-foreground">
        Filters apply to every number that can honour them. A source filter (channel, referrer, UTM,
        entry page) selects visits by their first page: sessions directly, and page views and
        visitors by the visit they belong to. A page filter applies to page views and visitors;
        kansoku would read it on sessions as their first page, so session numbers say they are not
        available. Device, browser, OS and country apply to everything. A site filter applies to
        everything too: page views and visitors on that site, and visits that started on it.
      </p>
    </div>
  )
}

/** The Reports page: its header, period, filters and tab bar around the active tab. */
export function ReportsLayout({
  today,
  search,
  children,
}: {
  today: CalendarDate
  search: ReportSearch
  children: ReactNode
}) {
  const { active } = useConnection()
  const pathname = useLocation({ select: (location) => location.pathname })
  const tab = tabOf(pathname)
  // A child route's own keys (a segment's dimension and value) are not the report's.
  const policy = reportPeriodPolicy(pathname)
  const report = useMemo(
    () => resolveReport(keepReport(search), today, policy),
    [search, today, policy],
  )
  const notice = periodNotice(report)
  return (
    <ReportProvider value={report}>
      <div className="flex flex-col gap-4 p-4">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-lg font-semibold">Reports</h1>
            <p className="text-sm text-muted-foreground">{tab.description}</p>
            <p className="text-xs text-muted-foreground" data-testid="report-range">
              {active.name} · {formatDateRange(report.current.from, report.current.to)}
              {report.canCompare ? (
                <> vs {formatDateRange(report.previous.from, report.previous.to)}</>
              ) : null}
              {report.isPartial ? (
                <span className="ml-2 font-medium text-foreground">In progress</span>
              ) : null}
            </p>
            {report.isPartial ? <PartialPeriodNote /> : null}
            {notice ? (
              <p className="text-xs text-muted-foreground" data-testid="report-notice">
                {notice}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <TeamSelect />
            <PeriodControl />
          </div>
        </header>
        <TabBar active={tab} />
        <FilterChips />
        {children}
      </div>
      <RightSidebarContent>
        <Explanation />
      </RightSidebarContent>
    </ReportProvider>
  )
}
