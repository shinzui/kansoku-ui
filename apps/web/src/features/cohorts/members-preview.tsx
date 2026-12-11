import { DEFAULT_RELAY_PAGE } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { useMemo, useState } from "react"

import { UserAvatar } from "@/features/users/avatar"
import { PersonName, personOf, usePeople } from "@/features/users/people"
import { useConnection } from "@/lib/connection"
import { formatNumber } from "@/lib/format"
import { links } from "@/lib/links"
import { cohortMembersQuery, cohortSizeQuery } from "@/lib/queries"
import { PageControls, pageFromSearch, type RelaySearch } from "@/lib/relay"

/**
 * The cohort's size and one page of members for a range the page's one control sets; the page's URL
 * stays about the cohort.
 */
export function MembersPreview({ id, range }: { id: string; range: { from: string; to: string } }) {
  const { active } = useConnection()
  const [search, setSearch] = useState<RelaySearch>({})
  const page = useMemo(() => pageFromSearch(search), [search])
  // A page of one range's members means nothing in another's.
  const [pagedRange, setPagedRange] = useState(range)
  if (pagedRange !== range) {
    setPagedRange(range)
    setSearch({})
  }
  const size = useQuery(cohortSizeQuery(active.id, id, range))
  const members = useQuery(cohortMembersQuery(active.id, id, { ...range, page }))
  const people = usePeople(members.data?.edges.map((edge) => edge.node) ?? [])
  return (
    <section className="flex flex-col gap-3" aria-labelledby="members-heading">
      <h2 id="members-heading" className="text-sm font-medium">
        Members
      </h2>
      {size.error ? <ErrorState error={size.error} /> : null}
      <p className="text-2xl font-semibold" data-testid="cohort-size-headline">
        {size.data ? formatNumber(size.data.size, { compact: false }) : "—"}
      </p>
      {members.error ? <ErrorState error={members.error} /> : null}
      {members.isPending ? <Skeleton className="h-24 w-full max-w-sm" /> : null}
      {members.data ? (
        <>
          <ul className="flex max-w-sm flex-col text-sm" data-testid="members-list">
            {members.data.edges.map((edge) => {
              const person = personOf(people, edge.node)
              return (
                <li key={edge.cursor} className="border-b py-1">
                  <Link
                    {...links.user(edge.node)}
                    className="break-all underline-offset-2 hover:underline"
                    data-testid="member-link"
                  >
                    {person ? (
                      <span className="flex items-center gap-2">
                        <UserAvatar userId={edge.node} person={person} />
                        <PersonName person={person} userId={edge.node} />
                      </span>
                    ) : (
                      edge.node
                    )}
                  </Link>
                </li>
              )
            })}
          </ul>
          {members.data.edges.length === 0 ? (
            <p className="text-sm text-muted-foreground">No members in this range.</p>
          ) : null}
          <PageControls
            pageInfo={members.data.pageInfo}
            size={page.first ?? page.last ?? DEFAULT_RELAY_PAGE}
            onPage={setSearch}
          />
        </>
      ) : null}
    </section>
  )
}
