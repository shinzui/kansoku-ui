import { Button } from "@kansoku-ui/ui/components/button"
import { useQuery } from "@tanstack/react-query"
import { XIcon } from "lucide-react"

import { SimpleSelect } from "@/features/explore/simple-select"
import { meiboStatusQuery, meiboTeamsQuery } from "@/lib/queries"

import { useReportNavigate } from "./period-control"
import { useReport } from "./report-context"

const EVERYONE = "everyone"

/** The organization's teams once the directory is on and readable; otherwise none. */
function useTeams() {
  const enabled = useQuery(meiboStatusQuery()).data?.enabled === true
  const teams = useQuery({ ...meiboTeamsQuery(), enabled }).data
  return { enabled, teams: teams?.state === "ok" ? teams.teams : [] }
}

/**
 * "Meibo team": narrows every figure to one team's members (ADR-17). Shown only with a directory,
 * so a deployment without Meibo reads as it always did.
 */
export function TeamSelect() {
  const { team } = useReport()
  const navigate = useReportNavigate()
  const { enabled, teams } = useTeams()
  if (!enabled || (teams.length === 0 && team === undefined)) return null
  const options = [
    { id: EVERYONE, label: "Everyone" },
    ...teams.map((entry) => ({ id: entry.id, label: entry.displayName })),
  ]
  if (team !== undefined && !teams.some((entry) => entry.id === team)) {
    options.push({ id: team, label: "Unknown team" })
  }
  return (
    <SimpleSelect
      label="Meibo team"
      value={team ?? EVERYONE}
      options={options}
      className="w-auto min-w-40"
      testId="report-team"
      onChange={(id) =>
        navigate((search) => ({ ...search, team: id === EVERYONE ? undefined : id }))
      }
    />
  )
}

/** The active team, named, and removable like the other report filters. */
export function TeamChip() {
  const { team } = useReport()
  const navigate = useReportNavigate()
  const { teams } = useTeams()
  if (team === undefined) return null
  const label = `Team: ${teams.find((entry) => entry.id === team)?.displayName ?? team}`
  return (
    <li
      data-testid="report-team-chip"
      className="flex h-7 items-center gap-1 rounded-md border border-border bg-muted/40 pr-0.5 pl-2 text-xs"
    >
      <span>{label}</span>
      <Button
        size="icon-xs"
        variant="ghost"
        aria-label={`Remove ${label} filter`}
        onPress={() => navigate((search) => ({ ...search, team: undefined }))}
      >
        <XIcon />
      </Button>
    </li>
  )
}
