import type { CalendarDate } from "@internationalized/date"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kansoku-ui/ui/components/table"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"

import { formatDateRange } from "@/lib/format"
import { links } from "@/lib/links"
import { meiboTeamQuery, meiboTeamsQuery } from "@/lib/queries"

import { MeasureSelect, PeriodSelect, TeamFigure, TeamsComparison } from "./parts"
import { resolveTeamsPeriod, TEAM_MEASURE_LABELS, TEAM_MEASURES, type TeamsSearch } from "./search"

function MemberCount({ teamId }: { teamId: string }) {
  const answer = useQuery(meiboTeamQuery(teamId)).data
  if (answer === undefined) return <Skeleton className="h-4 w-8" />
  if (answer.state !== "ok") return <span className="text-muted-foreground">—</span>
  return (
    <span className="tabular-nums" data-testid="team-members">
      {answer.truncated ? `${answer.members}+` : answer.members}
    </span>
  )
}

/**
 * The organization's Meibo teams and their members' activity (ADR-17). Each figure is one exact
 * kansoku answer for the team's members; one that cannot be exact says so.
 */
export function TeamsPage({ today, search }: { today: CalendarDate; search: TeamsSearch }) {
  const period = resolveTeamsPeriod(search, today).current
  const measure = search.measure ?? "sessions"
  const teams = useQuery(meiboTeamsQuery())
  const listed = teams.data?.state === "ok" ? teams.data.teams : []

  let body: React.ReactNode
  if (teams.isPending) body = <Skeleton className="h-40 w-full" />
  else if (teams.data?.state !== "ok") {
    body = (
      <p className="text-sm text-muted-foreground" data-testid="teams-unavailable">
        The Meibo directory could not be read, so teams cannot be listed.
      </p>
    )
  } else if (listed.length === 0) {
    body = (
      <p className="text-sm text-muted-foreground" data-testid="teams-empty">
        The organization has no active teams.
      </p>
    )
  } else {
    body = (
      <>
        <Table aria-label="Teams" data-testid="teams-table">
          <TableHeader>
            <TableHead id="team" isRowHeader>
              Team
            </TableHead>
            <TableHead id="members">Members</TableHead>
            {TEAM_MEASURES.map((id) => (
              <TableHead key={id} id={id}>
                {TEAM_MEASURE_LABELS[id]}
              </TableHead>
            ))}
          </TableHeader>
          <TableBody>
            {listed.map((team) => (
              <TableRow key={team.id} id={team.id} data-testid="teams-row">
                <TableCell>
                  <Link
                    {...links.team(team.id, { from: search.from, to: search.to })}
                    className="flex flex-col underline-offset-2 hover:underline"
                    data-testid="teams-row-link"
                  >
                    <span className="font-medium">{team.displayName}</span>
                    <span className="text-xs text-muted-foreground">@{team.handle}</span>
                  </Link>
                </TableCell>
                <TableCell>
                  <MemberCount teamId={team.id} />
                </TableCell>
                {TEAM_MEASURES.map((id) => (
                  <TableCell key={id}>
                    <TeamFigure teamId={team.id} measure={id} period={period} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-sm">{TEAM_MEASURE_LABELS[measure]} per day</CardTitle>
            <MeasureSelect value={measure} />
          </CardHeader>
          <CardContent>
            <TeamsComparison teams={listed} measure={measure} period={period} />
          </CardContent>
        </Card>
      </>
    )
  }

  return (
    <div className="flex flex-col gap-4 p-4" data-testid="teams-page">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg font-medium">Teams</h1>
          <p className="text-xs text-muted-foreground" data-testid="teams-subtitle">
            Meibo teams and their members' activity, {formatDateRange(period.from, period.to)}.
          </p>
        </div>
        <PeriodSelect today={today} period={period} />
      </header>
      {body}
    </div>
  )
}
