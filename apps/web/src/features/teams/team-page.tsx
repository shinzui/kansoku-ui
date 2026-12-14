import type { CalendarDate } from "@internationalized/date"
import type { MetricQuery, MetricResult } from "@kansoku-ui/api"
import { ErrorState, METRIC_PART_KEY, MetricChart, RankedTable } from "@kansoku-ui/charts"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useMemo } from "react"

import { PersonLabel, personOf, usePeople } from "@/features/users/people"
import { useConnection } from "@/lib/connection"
import { formatDateRange, formatRelativeTime } from "@/lib/format"
import { links } from "@/lib/links"
import { meiboTeamQuery, teamMetricQuery, usersQuery } from "@/lib/queries"

import { isTeamUnavailable, PeriodSelect, TeamFigure } from "./parts"
import {
  measureQuery,
  resolveTeamsPeriod,
  TEAM_MEASURE_LABELS,
  TEAM_MEASURES,
  type TeamsSearch,
} from "./search"

type Period = ReturnType<typeof resolveTeamsPeriod>["current"]

/** One team figure's loading, refusal and error states, so each panel stands alone. */
function TeamAnswer({
  teamId,
  query,
  empty,
  children,
}: {
  teamId: string
  query: MetricQuery
  empty: string
  children: (result: MetricResult) => React.ReactNode
}) {
  const { active } = useConnection()
  const answer = useQuery(teamMetricQuery(active.id, query, teamId))
  if (answer.error) {
    return isTeamUnavailable(answer.error) ? (
      <p className="text-sm text-muted-foreground" data-testid="team-unavailable">
        {answer.error.detail ?? "Not available for this team."}
      </p>
    ) : (
      <ErrorState error={answer.error} />
    )
  }
  if (!answer.data) return <Skeleton className="h-24 w-full" />
  if (answer.data.points.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="team-empty">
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
}: {
  testId: string
  title: string
  caption?: string
  children: React.ReactNode
}) {
  return (
    <Card data-testid={testId} className="min-w-0">
      <CardHeader>
        <CardTitle className="text-sm">{title}</CardTitle>
        {caption ? <p className="text-xs text-muted-foreground">{caption}</p> : null}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

const COUNT_COLUMNS = [{ label: "Page views", valueKind: "count" as const }]

/** `RankedTable` reads one column named for the part; kansoku's answer has none, so name it. */
function Ranking({
  result,
  dimension,
  label,
  ariaLabel,
}: {
  result: MetricResult
  dimension: string
  label: string
  ariaLabel: string
}) {
  const ranked = useMemo(
    () => ({
      ...result,
      points: result.points.map((point) => ({
        ...point,
        group: { ...point.group, [METRIC_PART_KEY]: "Page views" },
      })),
    }),
    [result],
  )
  return (
    <RankedTable
      result={ranked}
      dimension={dimension}
      columns={COUNT_COLUMNS}
      valueHeader={label}
      valueLabel={(value) => value ?? "(none)"}
      ariaLabel={ariaLabel}
      limit={10}
    />
  )
}

/** The team's members kansoku knows, with their last activity; names come from the directory. */
function Members({ teamId }: { teamId: string }) {
  const { active } = useConnection()
  const users = useQuery(usersQuery(active.id, { order: "last_seen", team: teamId }))
  const rows = users.data?.edges.map((edge) => edge.node) ?? []
  const people = usePeople(rows.map((row) => row.userId))
  if (users.error) return <ErrorState error={users.error} />
  if (!users.data) return <Skeleton className="h-24 w-full" />
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="team-members-empty">
        No member of this team has activity in Kansoku.
      </p>
    )
  }
  return (
    <ul className="flex flex-col divide-y" aria-label="Members" data-testid="team-members-list">
      {rows.map((row) => (
        <li
          key={row.userId}
          className="flex items-center justify-between gap-3 py-1.5"
          data-testid="team-member"
        >
          <Link {...links.user(row.userId)} className="min-w-0 hover:underline">
            <PersonLabel userId={row.userId} person={personOf(people, row.userId)} />
          </Link>
          <span className="shrink-0 text-xs text-muted-foreground">
            {row.lastSeenAt ? `Last seen ${formatRelativeTime(new Date(row.lastSeenAt))}` : ""}
          </span>
        </li>
      ))}
    </ul>
  )
}

function Header({ teamId }: { teamId: string }) {
  const team = useQuery(meiboTeamQuery(teamId)).data
  if (team === undefined) return <Skeleton className="h-10 w-60" />
  if (team.state !== "ok") {
    return (
      <div className="flex flex-col gap-0.5">
        <h1 className="text-lg font-medium">Team</h1>
        <p className="text-xs text-muted-foreground" data-testid="team-header-unavailable">
          {team.state === "not_found"
            ? "This team is not in the directory."
            : "The Meibo directory could not be read."}
        </p>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-0.5">
      <h1 className="text-lg font-medium" data-testid="team-name">
        {team.team.displayName}
      </h1>
      <p className="text-xs text-muted-foreground" data-testid="team-handle">
        @{team.team.handle} ·{" "}
        {team.members === 1 ? "1 member" : `${team.members}${team.truncated ? "+" : ""} members`}{" "}
        with an analytics ID
      </p>
    </div>
  )
}

function DailyChart({ teamId, period }: { teamId: string; period: Period }) {
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
      {TEAM_MEASURES.map((measure) => {
        const query = measureQuery(measure, period, "day")
        return (
          <Panel
            key={measure}
            testId={`team-daily-${measure}`}
            title={`${TEAM_MEASURE_LABELS[measure]} per day`}
          >
            <TeamAnswer teamId={teamId} query={query} empty="No activity in this period.">
              {(result) => (
                <MetricChart
                  kind="line"
                  grain="day"
                  height={180}
                  result={result}
                  query={query}
                  options={{
                    valueKind: "count",
                    ariaLabel: `${TEAM_MEASURE_LABELS[measure]} per day`,
                  }}
                />
              )}
            </TeamAnswer>
          </Panel>
        )
      })}
    </div>
  )
}

/** One Meibo team's members and activity (ADR-17); every figure is one exact team answer. */
export function TeamPage({
  teamId,
  today,
  search,
}: {
  teamId: string
  today: CalendarDate
  search: TeamsSearch
}) {
  const period = resolveTeamsPeriod(search, today).current
  return (
    <div className="flex flex-col gap-4 p-4" data-testid="team-page">
      <nav aria-label="Breadcrumb" className="text-xs text-muted-foreground">
        <Link {...links.teams({ from: search.from, to: search.to })} className="hover:underline">
          Teams
        </Link>
      </nav>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <Header teamId={teamId} />
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {formatDateRange(period.from, period.to)}
          </span>
          <PeriodSelect today={today} period={period} />
        </div>
      </header>
      <dl className="grid grid-cols-3 gap-3" data-testid="team-totals">
        {TEAM_MEASURES.map((measure) => (
          <div key={measure} className="flex flex-col gap-0.5 rounded-md border p-3">
            <dt className="text-xs text-muted-foreground">{TEAM_MEASURE_LABELS[measure]}</dt>
            <dd className="text-xl font-medium">
              <TeamFigure teamId={teamId} measure={measure} period={period} />
            </dd>
          </div>
        ))}
      </dl>
      <DailyChart teamId={teamId} period={period} />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Panel testId="team-members" title="Members" caption="Members with activity in Kansoku.">
          <Members teamId={teamId} />
        </Panel>
        <Panel testId="team-pages" title="Top pages" caption="Page views in the period, by page.">
          <TeamAnswer
            teamId={teamId}
            query={measureQuery("page-views", period, "none", { groupBy: ["route"] })}
            empty="No page views in this period."
          >
            {(result) => (
              <Ranking
                result={result}
                dimension="route"
                label="Page"
                ariaLabel="Page views of the team by page"
              />
            )}
          </TeamAnswer>
        </Panel>
        <Panel testId="team-sites" title="Sites" caption="Page views in the period, by site.">
          <TeamAnswer
            teamId={teamId}
            query={measureQuery("page-views", period, "none", { groupBy: ["host"] })}
            empty="No page views in this period."
          >
            {(result) => (
              <Ranking
                result={result}
                dimension="host"
                label="Site"
                ariaLabel="Page views of the team by site"
              />
            )}
          </TeamAnswer>
        </Panel>
      </div>
    </div>
  )
}
