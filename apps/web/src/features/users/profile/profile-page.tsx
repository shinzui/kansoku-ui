import type { CalendarDate } from "@internationalized/date"
import {
  GOVERNED_TRAITS,
  KansokuError,
  type TraitObservation,
  type UserProfile,
} from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Badge } from "@kansoku-ui/ui/components/badge"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
} from "@kansoku-ui/ui/components/breadcrumb"
import { Button } from "@kansoku-ui/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { toast } from "@kansoku-ui/ui/components/sonner"
import { useQuery } from "@tanstack/react-query"
import { Link, useRouter } from "@tanstack/react-router"
import { CopyIcon } from "lucide-react"

import { USER_TRAIT_LABELS, type UserTrait } from "@/features/users/directory/search"
import { useConnection } from "@/lib/connection"
import { formatInstant, formatInstantDay, formatNumber, formatRelativeTime } from "@/lib/format"
import { links } from "@/lib/links"
import { userQuery } from "@/lib/queries"

import { UserAvatar } from "../avatar"
import { personOf, usePeople, usePersonName } from "../people"
import { describeEvidence, describeStitching } from "./describe"
import { EventHistory } from "./history"
import { ProfileInsights } from "./insights"
import type { ProfileSearch } from "./search"

function ProfileBreadcrumb({ userId }: { userId: string }) {
  const router = useRouter()
  const name = usePersonName(userId)
  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          <BreadcrumbLink href={router.buildLocation(links.users()).href}>Users</BreadcrumbLink>
        </BreadcrumbItem>
        <BreadcrumbItem>
          <span className="max-w-[60vw] truncate text-foreground" data-testid="profile-breadcrumb">
            {name}
          </span>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  )
}

function activityLine(profile: UserProfile): string {
  const events = `${formatNumber(profile.eventCount, { compact: false })} ${profile.eventCount === 1 ? "event" : "events"}`
  if (profile.firstSeenAt === null || profile.lastSeenAt === null) {
    return `Identified user · ${events} · no activity yet`
  }
  return `Identified user · ${events} · first seen ${formatInstantDay(profile.firstSeenAt)}, last seen ${formatRelativeTime(new Date(profile.lastSeenAt))}`
}

async function copy(userId: string) {
  try {
    await navigator.clipboard.writeText(userId)
    toast("Copied")
  } catch {
    toast("Could not copy the ID")
  }
}

function ProfileHeader({ profile }: { profile: UserProfile }) {
  // The Meibo directory's name for a Shōmei-shaped ID, when this server has one (ADR-17).
  const person = personOf(usePeople([profile.userId]), profile.userId)
  return (
    <header data-testid="profile-header" className="flex flex-wrap items-center gap-3">
      <UserAvatar userId={profile.userId} size="lg" {...(person ? { person } : {})} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {person ? (
          <>
            <h1 className="text-lg font-semibold" data-testid="profile-person-name">
              {person.displayName}
            </h1>
            <p
              className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
              data-testid="profile-person-detail"
            >
              <span>@{person.handle}</span>
              {person.kind === "person" ? null : <Badge variant="outline">{person.kind}</Badge>}
              {person.lifecycle === "active" ? null : (
                <Badge variant="secondary" data-testid="profile-person-lifecycle">
                  {person.lifecycle}
                </Badge>
              )}
              {person.teams.map((team) => (
                <Link key={team.id} {...links.team(team.id)} className="hover:underline">
                  <Badge variant="outline" data-testid="profile-person-team">
                    {team.displayName}
                  </Badge>
                </Link>
              ))}
            </p>
            {person.description ? (
              <p className="text-sm" data-testid="profile-person-description">
                {person.description}
              </p>
            ) : null}
            <p className="text-xs break-all text-muted-foreground" data-testid="profile-user-id">
              {profile.userId}
            </p>
          </>
        ) : (
          <h1 className="text-lg font-semibold break-all" data-testid="profile-user-id">
            {profile.userId}
          </h1>
        )}
        <p className="text-xs text-muted-foreground" data-testid="profile-activity">
          {activityLine(profile)}
        </p>
      </div>
      <Button size="sm" variant="outline" onPress={() => void copy(profile.userId)}>
        <CopyIcon />
        Copy ID
      </Button>
    </header>
  )
}

function observationNote(observation: TraitObservation): { text: string; title: string } {
  const title = formatInstant(observation.observedAt)
  if (observation.origin === "set_once") {
    return { text: `set once, ${formatInstantDay(observation.observedAt)}`, title }
  }
  return { text: `set ${formatRelativeTime(new Date(observation.observedAt))}`, title }
}

function TraitRow({ label, observation }: { label: string; observation?: TraitObservation }) {
  if (!observation) {
    return (
      <li className="flex items-baseline justify-between gap-3 py-1.5 text-muted-foreground">
        <span>{label}</span>
        <span className="text-xs">Not set</span>
      </li>
    )
  }
  const note = observationNote(observation)
  return (
    <li className="flex items-baseline justify-between gap-3 py-1.5" data-testid="trait-row">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex min-w-0 flex-col items-end">
        <span className="truncate font-medium" data-testid="trait-value">
          {String(observation.value)}
        </span>
        <span className="text-xs text-muted-foreground" title={note.title}>
          {note.text}
        </span>
      </span>
    </li>
  )
}

const traitLabel = (trait: string) => USER_TRAIT_LABELS[trait as UserTrait] ?? trait

function TraitsCard({ profile }: { profile: UserProfile }) {
  const governed: readonly string[] = GOVERNED_TRAITS
  const set = GOVERNED_TRAITS.filter((trait) => profile.traits[trait])
  const unset = GOVERNED_TRAITS.filter((trait) => !profile.traits[trait])
  const extra = Object.keys(profile.traits)
    .filter((name) => !governed.includes(name))
    .toSorted()
  return (
    <Card data-testid="card-traits" className="min-w-0">
      <CardHeader>
        <CardTitle className="text-sm">Traits</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y text-sm">
          {[...set, ...extra].map((trait) => (
            <TraitRow key={trait} label={traitLabel(trait)} observation={profile.traits[trait]} />
          ))}
          {unset.map((trait) => (
            <TraitRow key={trait} label={traitLabel(trait)} />
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">
          Current values. “Set once” traits were initialized and never overwritten.
        </p>
      </CardContent>
    </Card>
  )
}

function IdentityCard({ profile }: { profile: UserProfile }) {
  return (
    <Card data-testid="card-identity" className="min-w-0">
      <CardHeader>
        <CardTitle className="text-sm">Identity</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">First seen</dt>
          <dd data-testid="identity-first-seen">
            {profile.firstSeenAt ? formatInstant(profile.firstSeenAt) : "No activity yet"}
          </dd>
          <dt className="text-muted-foreground">Last seen</dt>
          <dd data-testid="identity-last-seen">
            {profile.lastSeenAt ? formatInstant(profile.lastSeenAt) : "No activity yet"}
          </dd>
        </dl>
        <p data-testid="identity-evidence">{describeEvidence(profile.evidence)}</p>
        <p data-testid="identity-stitched">
          {describeStitching(profile.stitchedAnonymousSubjects)}
        </p>
        <p className="text-xs text-muted-foreground">
          Kansoku infers identity from these signals. It is not authentication.
        </p>
      </CardContent>
    </Card>
  )
}

function OrganizationCard({
  organization,
}: {
  organization: NonNullable<UserProfile["organization"]>
}) {
  const traits = Object.entries(organization.traits).toSorted(([left], [right]) =>
    left.localeCompare(right),
  )
  return (
    <Card data-testid="card-organization" className="min-w-0">
      <CardHeader>
        <CardTitle className="text-sm">Organisation</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 text-sm">
        <p>
          <Badge variant="secondary" data-testid="organization-id">
            {organization.organizationId}
          </Badge>
        </p>
        {traits.length > 0 ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            {traits.map(([name, value]) => (
              <div key={name} className="contents">
                <dt className="text-muted-foreground">{name}</dt>
                <dd>{String(value)}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-xs text-muted-foreground">No organisation traits are set.</p>
        )}
        <p className="text-xs text-muted-foreground">The user’s current organisation.</p>
      </CardContent>
    </Card>
  )
}

function NotFound({ userId }: { userId: string }) {
  return (
    <div className="flex flex-col items-start gap-2" data-testid="profile-not-found">
      <h1 className="text-lg font-semibold">No identified user ‘{userId}’ in this connection.</h1>
      <p className="text-sm text-muted-foreground">
        Anonymous visitors and erased users have no profile.
      </p>
      <Link {...links.users()} className="text-sm underline underline-offset-2">
        Back to users
      </Link>
    </div>
  )
}

function ProfileSkeleton() {
  return (
    <div className="flex flex-col gap-4" data-testid="profile-loading">
      <Skeleton className="h-12 w-72" />
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <Skeleton className="h-56" />
        <Skeleton className="h-56" />
        <Skeleton className="h-56" />
      </div>
    </div>
  )
}

/** One identified user: who they are, how kansoku linked them, and what they did. */
export function UserProfilePage({
  userId,
  search,
  today,
}: {
  userId: string
  search: ProfileSearch
  today: CalendarDate
}) {
  const { active } = useConnection()
  const { data: profile, error, isPending } = useQuery(userQuery(active.id, userId))
  let body: React.ReactNode
  if (isPending) body = <ProfileSkeleton />
  else if (error instanceof KansokuError && error.status === 404)
    body = <NotFound userId={userId} />
  else if (error || !profile) body = <ErrorState error={error} />
  else {
    body = (
      <>
        <ProfileHeader profile={profile} />
        <section
          aria-label="About this user"
          className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3"
        >
          <TraitsCard profile={profile} />
          <IdentityCard profile={profile} />
          {profile.organization ? <OrganizationCard organization={profile.organization} /> : null}
        </section>
        {/* Per-user activity charts (EP-32) render here, between the cards and the history. */}
        <ProfileInsights userId={profile.userId} profile={profile} />
        <EventHistory userId={profile.userId} profile={profile} search={search} today={today} />
      </>
    )
  }
  return (
    <div className="flex flex-col gap-4 p-4">
      <ProfileBreadcrumb userId={userId} />
      {body}
    </div>
  )
}
