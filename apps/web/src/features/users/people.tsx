import type { MeiboPerson, PeopleAnswer } from "@kansoku-ui/api/server"
import { useQuery } from "@tanstack/react-query"

import { peopleQuery } from "@/lib/queries"

import { UserAvatar } from "./avatar"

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

/** The words a screen uses for an analytics ID: the directory name, or the ID itself. */
export function nameOf(person: MeiboPerson | undefined, userId: string): string {
  return person?.displayName ?? userId
}

/** `nameOf` for one ID, for headings, breadcrumbs and accessible labels. */
export function usePersonName(userId: string): string {
  return nameOf(personOf(usePeople([userId]), userId), userId)
}

/**
 * Who an analytics ID is, everywhere one is shown (ADR-17): the avatar and the directory name over
 * the handle and teams, with the ID as the title; or the monogram and the ID, exactly as before,
 * when the directory does not name it.
 */
export function PersonLabel({
  userId,
  person,
  className,
}: {
  userId: string
  person: MeiboPerson | undefined
  className?: string
}) {
  return (
    <span className={className ?? "flex min-w-0 items-center gap-2"} data-testid="person-label">
      <UserAvatar userId={userId} {...(person ? { person } : {})} />
      {person ? (
        <span className="max-w-64 min-w-0">
          <PersonName person={person} userId={userId} />
        </span>
      ) : (
        <span className="max-w-64 truncate">{userId}</span>
      )}
    </span>
  )
}
