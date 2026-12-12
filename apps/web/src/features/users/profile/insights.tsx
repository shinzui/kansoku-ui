import type { CalendarDate } from "@internationalized/date"
import {
  type DateRange,
  KansokuError,
  type MetricQuery,
  type MetricResult,
  type RangePresetId,
  rangePresets,
  todayUtc,
  toSearch,
  type UserProfile,
  userFilterGroup,
  WHOLE_RANGE,
} from "@kansoku-ui/api"
import { ErrorState, METRIC_PART_KEY, MetricChart, RankedTable, StatTile } from "@kansoku-ui/charts"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useQueries, useQuery, type UseQueryResult } from "@tanstack/react-query"
import { Link, useNavigate, useRouter } from "@tanstack/react-router"
import { useMemo, useState } from "react"

import { createDefaultMetricState, queryOfState } from "@/features/explore"
import { SimpleSelect } from "@/features/explore/simple-select"
import { useKeyEvents } from "@/features/reports/key-events/use-key-events"
import { valueLabel } from "@/features/reports/search"
import { useConnection } from "@/lib/connection"
import { formatDateRange, formatDay, formatNumber } from "@/lib/format"
import { links } from "@/lib/links"
import { cohortsQuery, metricQuery } from "@/lib/queries"
import { openTab } from "@/shell/tabs/store"

import { usePersonName } from "../people"
import {
  DEFAULT_INSIGHT_PRESET,
  firstDayRange,
  INSIGHT_PRESETS,
  type InsightPeriod,
  insightPeriod,
} from "./insights-period"

/** Saved cohorts checked for membership: one query each (MasterPlan 6, EP-32's Decision Log). */
const MAX_COHORT_CHECKS = 8

type MetricAnswer = UseQueryResult<MetricResult, Error>

function queryFor(
  userId: string,
  range: DateRange,
  route: MetricQuery["route"],
  extra: Partial<MetricQuery> = {},
): MetricQuery {
  return {
    route,
    from: range.from,
    to: range.to,
    timeGrain: WHOLE_RANGE,
    filters: [userFilterGroup(userId)],
    ...extra,
  } as MetricQuery
}

/** `RankedTable` reads one column named for the part; kansoku's answer has none, so name it. */
function asRanked(result: MetricResult, label: string): MetricResult {
  return {
    ...result,
    points: result.points.map((point) => ({
      ...point,
      group: { ...point.group, [METRIC_PART_KEY]: label },
    })),
  }
}

const isRejected = (error: unknown) =>
  error instanceof KansokuError &&
  (error.code === "invalid_metric" || error.code === "invalid_filter")

/** A panel's loading, error and empty states, so each figure stands or falls alone. */
function PanelBody({
  answer,
  empty,
  children,
}: {
  answer: MetricAnswer
  empty: string
  children: (result: MetricResult) => React.ReactNode
}) {
  if (answer.error) {
    return isRejected(answer.error) ? (
      <p className="text-sm text-muted-foreground" data-testid="insight-unavailable">
        Not available for a single user.
      </p>
    ) : (
      <ErrorState error={answer.error} />
    )
  }
  if (!answer.data) return <Skeleton className="h-24 w-full" />
  if (answer.data.points.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="insight-empty">
        {empty}
      </p>
    )
  }
  return <>{children(answer.data)}</>
}

function Panel({
  testId,
  title,
  caption,
  children,
  className,
}: {
  testId: string
  title: string
  caption?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <Card data-testid={testId} className={`min-w-0 ${className ?? ""}`}>
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
        {caption ? <p className="text-xs text-muted-foreground">{caption}</p> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

const COUNT_COLUMNS = [{ label: "Count", valueKind: "count" as const }]

function Ranking({
  result,
  dimension,
  label,
  ariaLabel,
  rowHref,
  labelOf,
}: {
  result: MetricResult
  dimension: string
  label: string
  ariaLabel: string
  rowHref?: (value: string | null) => string
  labelOf?: (value: string | null) => string
}) {
  const ranked = useMemo(() => asRanked(result, "Count"), [result])
  return (
    <RankedTable
      result={ranked}
      dimension={dimension}
      columns={COUNT_COLUMNS}
      valueHeader={label}
      valueLabel={labelOf ?? ((value) => valueLabel(dimension, value))}
      ariaLabel={ariaLabel}
      limit={8}
      {...(rowHref ? { rowHref } : {})}
    />
  )
}

function Tile({
  testId,
  title,
  caption,
  answer,
  empty,
  valueKind = "count",
}: {
  testId: string
  title: string
  caption: string
  answer: MetricAnswer
  empty: string
  valueKind?: "count" | "amount"
}) {
  return (
    <div data-testid={testId} className="min-w-0">
      {answer.error ? (
        <Card size="sm">
          <CardContent>
            {isRejected(answer.error) ? (
              <p className="text-xs text-muted-foreground">Not available for a single user.</p>
            ) : (
              <ErrorState error={answer.error} />
            )}
          </CardContent>
        </Card>
      ) : answer.data ? (
        <StatTile
          result={answer.data}
          title={title}
          caption={answer.data.points.length === 0 ? empty : caption}
          options={{ valueKind, ariaLabel: title }}
        />
      ) : (
        <Skeleton className="h-24 w-full" />
      )}
    </div>
  )
}

/** Days with at least one event, from the calendar's own answer (ADR-8: one answer, named). */
function ActiveDaysTile({ answer }: { answer: MetricAnswer }) {
  const days = answer.data?.points.filter((point) => point.value > 0).length
  return (
    <Card size="sm" data-testid="insight-active-days" className="min-w-0">
      <CardContent className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">Active days</span>
        {answer.error ? (
          <ErrorState error={answer.error} />
        ) : days === undefined ? (
          <Skeleton className="h-8 w-16" />
        ) : (
          <span className="text-2xl font-semibold" data-testid="stat-value">
            {formatNumber(days)}
          </span>
        )}
        <span className="text-xs text-muted-foreground">
          Days with at least one event, from the calendar below
        </span>
      </CardContent>
    </Card>
  )
}

/** The group value with the largest count, or undefined for an empty answer. */
function topValue(result: MetricResult | undefined, dimension: string) {
  return result?.points.toSorted((left, right) => right.value - left.value)[0]?.group[dimension]
}

function Arrival({ userId, firstDay }: { userId: string; firstDay: DateRange | null }) {
  const { active } = useConnection()
  const channel = useQuery({
    ...metricQuery(
      active.id,
      queryFor(userId, firstDay ?? { from: todayUtc(), to: todayUtc() }, "acquisition", {
        groupBy: ["channel"],
      }),
    ),
    enabled: firstDay !== null,
  })
  const landing = useQuery({
    ...metricQuery(
      active.id,
      queryFor(userId, firstDay ?? { from: todayUtc(), to: todayUtc() }, "acquisition", {
        groupBy: ["entry_page"],
      }),
    ),
    enabled: firstDay !== null,
  })
  if (firstDay === null) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="arrival-pending">
        Their first visit is today; how they arrived shows once that UTC day is complete.
      </p>
    )
  }
  if (channel.error || landing.error) {
    return <ErrorState error={channel.error ?? landing.error} />
  }
  if (!channel.data || !landing.data) return <Skeleton className="h-6 w-full" />
  const source = topValue(channel.data, "channel")
  const page = topValue(landing.data, "entry_page")
  if (source === undefined) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="arrival-text">
        No session on their first day, {formatDay(firstDay.from)}, carries an arrival.
      </p>
    )
  }
  return (
    <p className="text-sm" data-testid="arrival-text">
      First came from <strong>{valueLabel("channel", source ?? null)}</strong>
      {page ? (
        <>
          , landing on <strong>{page}</strong>
        </>
      ) : null}
      , on {formatDay(firstDay.from)}.
    </p>
  )
}

function KeyEventsPanel({ byName }: { byName: MetricAnswer }) {
  const { keyEvents, isPending } = useKeyEvents()
  const router = useRouter()
  if (isPending || !byName.data) return <Skeleton className="h-20 w-full" />
  if (keyEvents.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="key-events-none">
        No key events are marked.{" "}
        <Link {...links.reports()} className="underline underline-offset-2">
          Mark them on the Reports page
        </Link>
        .
      </p>
    )
  }
  const counts = new Map(
    byName.data.points.map((point) => [point.group.event_name ?? "", point.value]),
  )
  return (
    <ul className="flex flex-col divide-y text-sm">
      {keyEvents.map((keyEvent) => {
        const count = counts.get(keyEvent.event) ?? 0
        return (
          <li
            key={keyEvent.id}
            className="flex items-center justify-between gap-3 py-1.5"
            data-testid="key-event-row"
            data-reached={count > 0}
          >
            <span className="flex min-w-0 items-center gap-2">
              <a
                href={router.buildLocation(links.event(keyEvent.event)).href}
                className="truncate underline-offset-2 hover:underline"
              >
                {keyEvent.event}
              </a>
              <Badge variant="outline">{keyEvent.role}</Badge>
            </span>
            <span className={count > 0 ? "" : "text-muted-foreground"}>
              {count > 0
                ? `Reached ${formatNumber(count)} ${count === 1 ? "time" : "times"}`
                : "Not reached in this period"}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function CohortsPanel({ userId, range }: { userId: string; range: DateRange }) {
  const { active } = useConnection()
  const cohorts = useQuery(cohortsQuery(active.id, { first: 100 }))
  const all = cohorts.data?.edges.map((edge) => edge.node) ?? []
  const checked = all.slice(0, MAX_COHORT_CHECKS)
  const answers = useQueries({
    queries: checked.map((cohort) =>
      metricQuery(
        active.id,
        queryFor(userId, range, "users", { groupBy: [`cohort:${cohort.id}` as const] }),
      ),
    ),
  })
  if (cohorts.error) return <ErrorState error={cohorts.error} />
  if (!cohorts.data) return <Skeleton className="h-12 w-full" />
  if (all.length === 0) {
    return <p className="text-sm text-muted-foreground">No saved cohorts yet.</p>
  }
  if (answers.some((answer) => answer.isPending)) return <Skeleton className="h-12 w-full" />
  const failed = answers.find((answer) => answer.error)?.error
  if (failed) return <ErrorState error={failed} />
  const statuses = checked.map((cohort, index) => {
    const points = answers[index]?.data?.points ?? []
    const inside = points.some(
      (point) => point.group[`cohort:${cohort.id}`] === "in" && point.value > 0,
    )
    return { cohort, inside, observed: points.length > 0 }
  })
  if (statuses.every((status) => !status.observed)) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="cohorts-inactive">
        This user was not active in the period, so cohort membership cannot be read for it.
      </p>
    )
  }
  const members = statuses.filter((status) => status.inside)
  const others = statuses.length - members.length
  return (
    <div className="flex flex-col gap-2 text-sm">
      {members.length > 0 ? (
        <p className="flex flex-wrap items-center gap-1.5" data-testid="cohorts-in">
          <span>In:</span>
          {members.map(({ cohort }) => (
            <Link key={cohort.id} {...links.cohort(cohort.id)}>
              <Badge variant="secondary">{cohort.definition.name}</Badge>
            </Link>
          ))}
        </p>
      ) : (
        <p data-testid="cohorts-in">In none of the checked cohorts.</p>
      )}
      {others > 0 && members.length > 0 ? (
        <p className="text-muted-foreground">
          Not in {others} other {others === 1 ? "cohort" : "cohorts"}.
        </p>
      ) : null}
      {all.length > checked.length ? (
        <p className="text-xs text-muted-foreground" data-testid="cohorts-checked">
          Checked {checked.length} of{" "}
          {cohorts.data.pageInfo.hasNextPage ? `${all.length}+` : all.length} cohorts.
        </p>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Membership as of {formatDay(range.to)}, for activity in the period.
      </p>
    </div>
  )
}

function PeriodSelect({
  preset,
  onChange,
}: {
  preset: RangePresetId
  onChange: (preset: RangePresetId) => void
}) {
  return (
    <SimpleSelect
      label="Period"
      value={preset}
      options={INSIGHT_PRESETS.map((id) => ({
        id,
        label: rangePresets.find((candidate) => candidate.id === id)?.label ?? id,
      }))}
      className="w-auto min-w-40"
      testId="insights-period"
      onChange={(id) => onChange(id as RangePresetId)}
    />
  )
}

function ActivityPanels({
  userId,
  range,
  firstDay,
}: {
  userId: string
  range: DateRange
  firstDay: DateRange | null
}) {
  const { active } = useConnection()
  const router = useRouter()
  const personName = usePersonName(userId)
  const run = (query: MetricQuery) => metricQuery(active.id, query)
  const [calendar, byName, pages, devices, browsers, countries, revenue] = useQueries({
    queries: [
      run(queryFor(userId, range, "events", { timeGrain: "day" })),
      run(queryFor(userId, range, "events", { groupBy: ["event_name"] })),
      run(queryFor(userId, range, "page-views", { groupBy: ["route"] })),
      run(queryFor(userId, range, "sessions", { groupBy: ["device_class"] })),
      run(queryFor(userId, range, "sessions", { groupBy: ["browser_family"] })),
      run(queryFor(userId, range, "sessions", { groupBy: ["country_code"] })),
      run(queryFor(userId, range, "revenue", { timeGrain: "day" })),
    ],
  }) as MetricAnswer[] as [
    MetricAnswer,
    MetricAnswer,
    MetricAnswer,
    MetricAnswer,
    MetricAnswer,
    MetricAnswer,
    MetricAnswer,
  ]
  const hasRevenue = (revenue.data?.points ?? []).some((point) => point.value !== 0)
  const eventHref = (name: string | null) =>
    name === null ? "" : router.buildLocation(links.event(name)).href
  return (
    <>
      <div
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5"
        data-testid="insight-tiles"
      >
        <Tile
          testId="insight-events-total"
          title="Events"
          caption="Every event, identity events included"
          answer={calendar}
          empty="No events in this period"
        />
        <ActiveDaysTile answer={calendar} />
        <Tile
          testId="insight-page-views"
          title="Page views"
          caption="Pages viewed, stitched visits included"
          answer={pages}
          empty="No page views in this period"
        />
        <Tile
          testId="insight-sessions"
          title="Sessions"
          caption="Visits this user started"
          answer={devices}
          empty="No sessions in this period"
        />
        {hasRevenue ? (
          <Tile
            testId="insight-revenue"
            title="Revenue"
            caption="Sum of the period's daily revenue"
            answer={revenue}
            empty=""
            valueKind="amount"
          />
        ) : null}
      </div>
      <Panel
        testId="insight-calendar"
        title="Active days"
        caption="Events per UTC day; empty days had none."
      >
        <PanelBody answer={calendar} empty="No events in this period.">
          {(result) => (
            <MetricChart
              result={result}
              query={queryFor(userId, range, "events", { timeGrain: "day" })}
              kind="calendar"
              grain="day"
              options={{ valueKind: "count", ariaLabel: `Events per day of ${personName}` }}
              height={160}
            />
          )}
        </PanelBody>
      </Panel>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel
          testId="insight-events"
          title="What they do"
          caption="Events in the period, by name."
        >
          <PanelBody answer={byName} empty="No events in this period.">
            {(result) => (
              <Ranking
                result={result}
                dimension="event_name"
                label="Event"
                ariaLabel={`Events of ${personName} by name`}
                rowHref={eventHref}
              />
            )}
          </PanelBody>
        </Panel>
        <Panel testId="insight-pages" title="Where" caption="Page views in the period, by page.">
          <PanelBody answer={pages} empty="No page views in this period.">
            {(result) => (
              <Ranking
                result={result}
                dimension="route"
                label="Page"
                ariaLabel={`Page views of ${personName} by page`}
              />
            )}
          </PanelBody>
        </Panel>
      </div>
      <Panel
        testId="insight-arrival"
        title="How they arrive"
        caption="Their first day's sessions, then every session in the period by device, browser and country."
      >
        <div className="flex flex-col gap-3">
          <Arrival userId={userId} firstDay={firstDay} />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {(
              [
                ["device_class", "Device", devices],
                ["browser_family", "Browser", browsers],
                ["country_code", "Country", countries],
              ] as const
            ).map(([dimension, label, answer]) => (
              <div key={dimension} className="min-w-0" data-testid={`insight-${dimension}`}>
                <PanelBody answer={answer} empty="No sessions in this period.">
                  {(result) => (
                    <Ranking
                      result={result}
                      dimension={dimension}
                      label={label}
                      ariaLabel={`Sessions of ${personName} by ${label.toLowerCase()}`}
                    />
                  )}
                </PanelBody>
              </div>
            ))}
          </div>
        </div>
      </Panel>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <Panel
          testId="insight-key-events"
          title="Key events"
          caption="The workspace's key events this user reached in the period."
        >
          <KeyEventsPanel byName={byName} />
        </Panel>
        <Panel testId="insight-cohorts" title="Cohorts" caption="Saved cohorts this user is in.">
          <CohortsPanel userId={userId} range={range} />
        </Panel>
      </div>
    </>
  )
}

function periodCaption(period: InsightPeriod & { kind: "period" }): string {
  const days = formatDateRange(period.range.from, period.range.to)
  return period.clamped
    ? `${days}, from their first active day. Complete UTC days only.`
    : `${days}. Complete UTC days only.`
}

/**
 * One user's activity through the aggregate routes, narrowed by kansoku's `user_id` filter (its
 * IR-18): tiles, a calendar, what they do and where, how they arrive, key events and cohorts.
 * It sits between the identity cards and the event history, with its own complete-day period.
 */
export function ProfileInsights({ userId, profile }: { userId: string; profile: UserProfile }) {
  const navigate = useNavigate()
  const today: CalendarDate = useMemo(() => todayUtc(), [])
  const [preset, setPreset] = useState<RangePresetId>(DEFAULT_INSIGHT_PRESET)
  const period = insightPeriod(preset, today, profile.firstSeenAt)
  const firstDay = firstDayRange(profile.firstSeenAt, today)
  const openInExplore = () => {
    const state = { ...createDefaultMetricState(), filters: [userFilterGroup(userId)] }
    const tab = openTab("metric", toSearch(queryOfState(state)), userId)
    void navigate(links.explore(tab))
  }
  return (
    <section
      aria-labelledby="insights-heading"
      data-testid="profile-insights"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id="insights-heading" className="text-sm font-medium">
            Activity
          </h2>
          <p className="text-xs text-muted-foreground" data-testid="insights-range">
            {period.kind === "period"
              ? periodCaption(period)
              : "Their first activity is today; complete UTC days begin tomorrow."}
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <PeriodSelect preset={preset} onChange={setPreset} />
          <Button size="sm" variant="outline" onPress={openInExplore}>
            Open in Explore
          </Button>
        </div>
      </div>
      {period.kind === "period" ? (
        <ActivityPanels userId={userId} range={period.range} firstDay={firstDay} />
      ) : null}
    </section>
  )
}
