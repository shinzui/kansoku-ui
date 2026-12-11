import type { MeiboPerson, PeopleAnswer } from "@kansoku-ui/api/server"
import { useQuery } from "@tanstack/react-query"

import { peopleQuery } from "@/lib/queries"

/**
 * Who analytics IDs are in the Meibo directory (ADR-17), for the IDs a screen shows. Undefined
 * while loading, when the directory is off or unavailable, or when no ID is Shōmei-shaped: the
 * screen then shows bare IDs and monograms, as it always did.
 */
export function usePeople(ids: readonly string[]): PeopleAnswer | undefined {
  return useQuery(peopleQuery(ids)).data
}

/** The directory person behind an ID, if the answer names one. */
export function personOf(answer: PeopleAnswer | undefined, id: string): MeiboPerson | undefined {
  if (answer?.state !== "ok") return undefined
  const person = answer.people[id]
  return person === undefined || person === "unknown" ? undefined : person
}

/** `@ada · Engineering, Platform`. */
export function personDetail(person: MeiboPerson): string {
  const teams = person.teams.map((team) => team.displayName).join(", ")
  return teams ? `@${person.handle} · ${teams}` : `@${person.handle}`
}

/** A person's name over their handle and teams, with the analytics ID kept beside them. */
export function PersonName({ person, userId }: { person: MeiboPerson; userId: string }) {
  return (
    <span className="flex min-w-0 flex-col" data-testid="person-name" data-person={person.handle}>
      <span className="truncate font-medium">
        {person.displayName}
        {person.kind === "person" ? null : (
          <span className="ml-1 text-xs text-muted-foreground">({person.kind})</span>
        )}
      </span>
      <span className="truncate text-xs text-muted-foreground" title={userId}>
        {personDetail(person)}
      </span>
    </span>
  )
}
