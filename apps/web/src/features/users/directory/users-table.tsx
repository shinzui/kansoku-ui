import type { UserSummary } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { Input } from "@kansoku-ui/ui/components/input"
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
import { useEffect, useId, useMemo, useState } from "react"

import { type SelectOption, SimpleSelect } from "@/features/explore/simple-select"
import type { Period } from "@/features/reports/search"
import { useConnection } from "@/lib/connection"
import { formatDateRange, formatInstant, formatRelativeTime } from "@/lib/format"
import { links } from "@/lib/links"
import {
  cohortsQuery,
  couldNamePeople,
  meiboTeamsQuery,
  usersByNameQuery,
  usersQuery,
} from "@/lib/queries"
import { PageControls, pageFromSearch, type RelaySearch } from "@/lib/relay"
import type { TeamUsersPage } from "@/server/team-users"

import { PersonLabel, personOf, usePeople } from "../people"
import { useUsersNavigate } from "./navigate"
import {
  DIRECTORY_PAGE_SIZE,
  directoryInputOf,
  formatTraits,
  hasDirectoryFilters,
  sameTraitFilter,
  type TraitFilter,
  toggleTrait,
  USER_TRAIT_LABELS,
  type UserOrder,
  type UsersSearch,
  type UserTrait,
  withoutPage,
} from "./search"

const SEARCH_DEBOUNCE_MS = 300
const ANY_COHORT = "any"
const ANY_TEAM = "any"

const ORDER_LABELS: Record<UserOrder, string> = {
  last_seen: "Most recently active",
  first_seen: "Newest first",
}

/** The table's trait columns: the governed order, without traits nobody on this page has. */
const COLUMN_ORDER: readonly UserTrait[] = [
  "plan",
  "role",
  "country",
  "company_size",
  "signup_source",
  "initial_plan",
]

function SearchBox({ value }: { value: string | undefined }) {
  const navigate = useUsersNavigate()
  const id = useId()
  const [draft, setDraft] = useState(value ?? "")
  // A change from outside (back button, Clear filters) replaces the draft.
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    setDraft(value ?? "")
  }
  useEffect(() => {
    const next = draft.trim() === "" ? undefined : draft
    if (next === value) return
    const timer = setTimeout(
      () => navigate((search) => ({ ...withoutPage(search), q: next })),
      SEARCH_DEBOUNCE_MS,
    )
    return () => clearTimeout(timer)
  }, [draft, value, navigate])
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium">
        Search
      </label>
      <Input
        id={id}
        aria-label="Search users by ID"
        placeholder="User ID contains…"
        className="h-8 w-56 text-xs"
        maxLength={256}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        data-testid="users-search"
      />
    </div>
  )
}

function CohortSelect({ search }: { search: UsersSearch }) {
  const { active } = useConnection()
  const navigate = useUsersNavigate()
  const cohorts = useQuery(cohortsQuery(active.id, { first: 100 }))
  const options: SelectOption[] = [
    { id: ANY_COHORT, label: "Any cohort" },
    ...(cohorts.data?.edges ?? []).map(({ node }) => ({
      id: node.id,
      label: node.definition.name,
    })),
  ]
  if (search.cohort && !options.some((option) => option.id === search.cohort)) {
    options.push({ id: search.cohort, label: "A cohort not listed", disabled: true })
  }
  return (
    <div className="flex items-end gap-2">
      <SimpleSelect
        label="Cohort"
        value={search.cohort ?? ANY_COHORT}
        options={options}
        className="w-auto min-w-40"
        testId="users-cohort"
        onChange={(id) =>
          navigate((previous) => ({
            ...withoutPage(previous),
            cohort: id === ANY_COHORT ? undefined : id,
            cohortOp: id === ANY_COHORT ? undefined : previous.cohortOp,
          }))
        }
      />
      {search.cohort ? (
        <SimpleSelect
          label="Membership"
          value={search.cohortOp ?? "in"}
          options={[
            { id: "in", label: "In the cohort" },
            { id: "not_in", label: "Not in the cohort" },
          ]}
          className="w-auto min-w-40"
          testId="users-cohort-op"
          onChange={(id) =>
            navigate((previous) => ({
              ...withoutPage(previous),
              cohortOp: id === "not_in" ? "not_in" : undefined,
            }))
          }
        />
      ) : null}
    </div>
  )
}

/**
 * The Meibo team filter (ADR-17), shown only when this server has a directory it could read, or
 * when the URL already names a team.
 */
function TeamSelect({ search }: { search: UsersSearch }) {
  const navigate = useUsersNavigate()
  const teams = useQuery(meiboTeamsQuery())
  const listed = teams.data?.state === "ok" ? teams.data.teams : []
  if (teams.data?.state !== "ok" && !search.team) return null
  const options: SelectOption[] = [
    { id: ANY_TEAM, label: "Any team" },
    ...listed.map((team) => ({ id: team.id, label: team.displayName })),
  ]
  if (search.team && !options.some((option) => option.id === search.team)) {
    options.push({ id: search.team, label: "A team not listed", disabled: true })
  }
  return (
    <SimpleSelect
      label="Meibo team"
      value={search.team ?? ANY_TEAM}
      options={options}
      className="w-auto min-w-40"
      testId="users-team"
      onChange={(id) =>
        navigate((previous) => ({
          ...withoutPage(previous),
          team: id === ANY_TEAM ? undefined : id,
        }))
      }
    />
  )
}

function TraitCell({
  trait,
  value,
  traits,
}: {
  trait: UserTrait
  value: string | number | boolean | undefined
  traits: readonly TraitFilter[]
}) {
  const navigate = useUsersNavigate()
  if (value === undefined || typeof value === "boolean") {
    return <span className="text-muted-foreground">—</span>
  }
  const filter: TraitFilter = { trait, value }
  const applied = traits.some((candidate) => sameTraitFilter(candidate, filter))
  const label = `${USER_TRAIT_LABELS[trait]}: ${String(value)}`
  return (
    <Button
      size="xs"
      variant="ghost"
      className="h-auto px-1 font-normal"
      aria-label={applied ? `Remove filter ${label}` : `Filter by ${label}`}
      data-testid={`trait-cell-${trait}`}
      onPress={() =>
        navigate((search) => ({
          ...withoutPage(search),
          traits: formatTraits(toggleTrait(traits, filter)),
        }))
      }
    >
      {trait === "plan" ? <Badge variant="secondary">{String(value)}</Badge> : String(value)}
    </Button>
  )
}

function SeenCell({ instant, relative }: { instant: string | null; relative: boolean }) {
  if (instant === null) return <span className="text-muted-foreground">—</span>
  const absolute = formatInstant(instant)
  return relative ? (
    <span title={absolute}>{formatRelativeTime(new Date(instant))}</span>
  ) : (
    <span>{absolute}</span>
  )
}

function subtitleOf(period: Period, search: UsersSearch): string {
  const order =
    (search.order ?? "last_seen") === "last_seen" ? "most recently active first" : "newest first"
  return `Identified users active ${formatDateRange(period.from, period.to)}, ${order}.`
}

/** Identified users active in the period, under every page filter, fifty at a time. */
export function UsersTable({
  search,
  period,
  traits,
}: {
  search: UsersSearch
  period: Period
  traits: readonly TraitFilter[]
}) {
  const { active } = useConnection()
  const navigate = useUsersNavigate()
  const { input, unsupported } = useMemo(
    () => directoryInputOf(search, period, traits),
    [search, period, traits],
  )
  const page = useMemo(
    () => pageFromSearch({ ...search, first: search.first ?? DIRECTORY_PAGE_SIZE }),
    [search],
  )
  const users = useQuery({
    ...usersQuery(active.id, {
      ...input,
      page,
      ...(search.team === undefined ? {} : { team: search.team }),
    }),
    enabled: unsupported.length === 0,
  })
  // With a directory, the search also finds people by name (ADR-17): on the first page of an
  // unfiltered-by-team list, users kansoku did not match are listed first, marked as such.
  const firstPage = search.after === undefined && search.before === undefined
  const byName = useQuery({
    ...usersByNameQuery(active.id, input),
    enabled:
      unsupported.length === 0 &&
      firstPage &&
      search.team === undefined &&
      couldNamePeople(input.search ?? ""),
  })
  const { rows, namedOnly } = useMemo(() => {
    const listed = users.data?.edges.map((edge) => edge.node) ?? []
    const seen = new Set(listed.map((row) => row.userId))
    const extra =
      firstPage && search.team === undefined && byName.data?.state === "ok"
        ? byName.data.users.filter((row) => !seen.has(row.userId))
        : []
    return {
      rows: [...extra, ...listed] as UserSummary[],
      namedOnly: new Set(extra.map((row) => row.userId)),
    }
  }, [users.data, byName.data, firstPage, search.team])
  const people = usePeople(rows.map((row) => row.userId))
  // A team-filtered answer is one unpaged page that names its team (ADR-17).
  const team =
    users.data && "team" in users.data
      ? (users.data as Pick<TeamUsersPage, "team">).team
      : undefined
  const columns = COLUMN_ORDER.filter((trait) =>
    rows.some((row) => row.traits[trait] !== undefined),
  )
  const filtered = hasDirectoryFilters(search, traits)

  let body: React.ReactNode
  if (unsupported.length > 0) {
    body = (
      <p className="text-sm text-muted-foreground" data-testid="users-unsupported">
        The table cannot combine “Not set” with other values of{" "}
        {unsupported.map((trait) => USER_TRAIT_LABELS[trait].toLowerCase()).join(" or ")}: kansoku
        matches users on one condition per trait. Remove one of those filters to list users.
      </p>
    )
  } else if (users.error) {
    body = <ErrorState error={users.error} />
  } else if (users.isPending) {
    body = <Skeleton className="h-64 w-full" />
  } else if (rows.length === 0) {
    body = filtered ? (
      <div className="flex flex-col items-start gap-2" data-testid="users-no-match">
        <p className="text-sm text-muted-foreground">No users match these filters.</p>
        <Button
          size="xs"
          variant="outline"
          onPress={() =>
            navigate((previous) => ({
              ...withoutPage(previous),
              traits: undefined,
              q: undefined,
              cohort: undefined,
              cohortOp: undefined,
              team: undefined,
            }))
          }
        >
          Clear filters
        </Button>
      </div>
    ) : (
      <p className="text-sm text-muted-foreground" data-testid="users-empty">
        No identified users were active in this period. Users appear here after your app calls
        identify with a user ID.
      </p>
    )
  } else {
    body = (
      <>
        <Table aria-label="Identified users" data-testid="users-table">
          <TableHeader>
            <TableHead id="user" isRowHeader>
              User
            </TableHead>
            {columns.map((trait) => (
              <TableHead key={trait} id={trait}>
                {USER_TRAIT_LABELS[trait]}
              </TableHead>
            ))}
            <TableHead id="first">First seen</TableHead>
            <TableHead id="last">Last seen</TableHead>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const person = personOf(people, row.userId)
              return (
                <TableRow key={row.userId} id={row.userId} data-testid="users-row">
                  <TableCell>
                    <Link
                      {...links.user(row.userId)}
                      className="flex items-center gap-2 underline-offset-2 hover:underline"
                      data-testid="users-row-link"
                    >
                      <PersonLabel userId={row.userId} person={person} />
                    </Link>
                    {namedOnly.has(row.userId) ? (
                      <span
                        className="ml-1 text-xs text-muted-foreground"
                        data-testid="users-row-by-name"
                      >
                        matched by name
                      </span>
                    ) : null}
                  </TableCell>
                  {columns.map((trait) => (
                    <TableCell key={trait}>
                      <TraitCell trait={trait} value={row.traits[trait]} traits={traits} />
                    </TableCell>
                  ))}
                  <TableCell>
                    <SeenCell instant={row.firstSeenAt} relative={false} />
                  </TableCell>
                  <TableCell>
                    <SeenCell instant={row.lastSeenAt} relative />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        {team?.truncated ? (
          <p className="text-xs text-muted-foreground" data-testid="users-team-truncated">
            {team.displayName} has more members than the filter can list, so only some of them are
            shown.
          </p>
        ) : null}
        {users.data && team === undefined ? (
          <PageControls
            pageInfo={users.data.pageInfo}
            size={DIRECTORY_PAGE_SIZE}
            onPage={(next: RelaySearch) =>
              navigate((previous) => ({ ...withoutPage(previous), ...next }))
            }
          />
        ) : null}
      </>
    )
  }

  return (
    <section
      aria-labelledby="users-heading"
      data-testid="panel-users"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="users-heading" className="text-sm font-medium">
          Identified users
        </h2>
        <p className="text-xs text-muted-foreground" data-testid="users-subtitle">
          {subtitleOf(period, search)}
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3" data-testid="users-toolbar">
        <SearchBox value={search.q} />
        <SimpleSelect
          label="Order"
          value={search.order ?? "last_seen"}
          options={(["last_seen", "first_seen"] as const).map((id) => ({
            id,
            label: ORDER_LABELS[id],
          }))}
          className="w-auto min-w-48"
          testId="users-order"
          onChange={(id) =>
            navigate((previous) => ({
              ...withoutPage(previous),
              order: id === "first_seen" ? "first_seen" : undefined,
            }))
          }
        />
        <CohortSelect search={search} />
        <TeamSelect search={search} />
      </div>
      {body}
    </section>
  )
}
