import type { Cohort } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@kansoku-ui/ui/components/alert-dialog"
import { Button } from "@kansoku-ui/ui/components/button"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"

import { SimpleSelect } from "@/features/explore/simple-select"
import { useConnection } from "@/lib/connection"
import { formatInstant, formatNumber } from "@/lib/format"
import { links } from "@/lib/links"
import { meiboStatusQuery, meiboTeamsQuery, useSnapshotTeamCohort } from "@/lib/queries"

import { teamCohortName, teamHandleOf } from "./team-cohort-name"

/** The organization's teams, once the directory is on and readable. */
function useDirectoryTeams() {
  const enabled = useQuery(meiboStatusQuery()).data?.enabled === true
  const answer = useQuery({ ...meiboTeamsQuery(), enabled }).data
  return { enabled, teams: answer?.state === "ok" ? answer.teams : [] }
}

function members(size: number): string {
  return size === 1 ? "1 member" : `${formatNumber(size, { compact: false })} members`
}

const SNAPSHOT_NOTE =
  "The cohort is a snapshot of the team's members with an analytics ID, taken now. It does not follow later changes to the team; refresh it from its page when you want it to."

/** "From Meibo team…" on the Cohorts page: shown only with a directory (ADR-17). */
export function TeamCohortAction() {
  const { active } = useConnection()
  const navigate = useNavigate()
  const { enabled, teams } = useDirectoryTeams()
  const snapshot = useSnapshotTeamCohort(active.id)
  const [isOpen, setOpen] = useState(false)
  const [team, setTeam] = useState<string | null>(null)
  if (!enabled || teams.length === 0) return null
  const chosen = teams.find((entry) => entry.id === team)
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onPress={() => {
          snapshot.reset()
          setOpen(true)
        }}
      >
        From Meibo team…
      </Button>
      <AlertDialog isOpen={isOpen} onOpenChange={setOpen}>
        <AlertDialogHeader>
          <AlertDialogTitle>Cohort from a Meibo team</AlertDialogTitle>
          <AlertDialogDescription>{SNAPSHOT_NOTE}</AlertDialogDescription>
        </AlertDialogHeader>
        <SimpleSelect
          label="Team"
          value={team}
          placeholder="Choose a team"
          options={teams.map((entry) => ({ id: entry.id, label: entry.displayName }))}
          testId="team-cohort-team"
          onChange={setTeam}
        />
        {chosen ? (
          <p className="text-xs text-muted-foreground" data-testid="team-cohort-name">
            Saved as “{teamCohortName(chosen.handle)}”, replacing its members if it exists.
          </p>
        ) : null}
        {snapshot.error ? <ErrorState error={snapshot.error} /> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            isDisabled={team === null || snapshot.isPending}
            onPress={() => {
              if (team === null) return
              void snapshot.mutateAsync(team).then(
                (result) => {
                  toast(
                    `${result.created ? "Created" : "Refreshed"} ${result.cohort.definition.name}: ${members(result.size)}`,
                  )
                  setOpen(false)
                  void navigate(links.cohort(result.cohort.id))
                },
                () => undefined,
              )
            }}
          >
            Copy team
          </Button>
        </AlertDialogFooter>
      </AlertDialog>
    </>
  )
}

/** "Refresh from Meibo team" on a static cohort named for a current team. */
export function RefreshTeamCohort({ cohort }: { cohort: Cohort }) {
  const { active } = useConnection()
  const { enabled, teams } = useDirectoryTeams()
  const snapshot = useSnapshotTeamCohort(active.id)
  const [isOpen, setOpen] = useState(false)
  const { name, kind } = cohort.definition
  const handle = teamHandleOf(name)
  const team = handle === null ? undefined : teams.find((entry) => entry.handle === handle)
  if (!enabled || kind !== "static" || team === undefined) return null
  return (
    <>
      <Button
        size="sm"
        variant="outline"
        onPress={() => {
          snapshot.reset()
          setOpen(true)
        }}
      >
        Refresh from Meibo team
      </Button>
      <AlertDialog isOpen={isOpen} onOpenChange={setOpen}>
        <AlertDialogHeader>
          <AlertDialogTitle>Refresh from {team.displayName}?</AlertDialogTitle>
          <AlertDialogDescription>
            The cohort&apos;s members are replaced by the team&apos;s current members with an
            analytics ID. Anyone added by hand is removed.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {snapshot.error ? <ErrorState error={snapshot.error} /> : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            isDisabled={snapshot.isPending}
            onPress={() =>
              void snapshot.mutateAsync(team.id).then(
                (result) => {
                  toast(
                    `Refreshed ${name}: ${members(result.size)} as of ${formatInstant(result.snapshotAt)}`,
                  )
                  setOpen(false)
                },
                () => undefined,
              )
            }
          >
            Refresh cohort
          </Button>
        </AlertDialogFooter>
      </AlertDialog>
    </>
  )
}
