/** A team cohort's name prefix (ADR-17): `Meibo team: <handle>`. */
const PREFIX = "Meibo team: "

/** The cohort a Meibo team is copied into, found again by this exact name. */
export const teamCohortName = (handle: string) => `${PREFIX}${handle}`

/** The team handle a cohort name stands for, or null when it is not a team cohort's name. */
export function teamHandleOf(name: string): string | null {
  return name.startsWith(PREFIX) && name.length > PREFIX.length ? name.slice(PREFIX.length) : null
}
