import { DEFAULT_RELAY_PAGE } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useQuery } from "@tanstack/react-query"
import { useMemo, useState } from "react"

import { DateRangeControl } from "@/features/explore"
import { useConnection } from "@/lib/connection"
import { formatNumber } from "@/lib/format"
import { cohortMembersQuery, cohortSizeQuery } from "@/lib/queries"
import { PageControls, pageFromSearch, type RelaySearch } from "@/lib/relay"

import { defaultCohortRange } from "./range"

/** The cohort's size and one page of members for a range; the page's URL stays about the cohort. */
export function MembersPreview({ id }: { id: string }) {
  const { active } = useConnection()
  const [range, setRange] = useState(defaultCohortRange)
  const [search, setSearch] = useState<RelaySearch>({})
  const page = useMemo(() => pageFromSearch(search), [search])
  const size = useQuery(cohortSizeQuery(active.id, id, range))
  const members = useQuery(cohortMembersQuery(active.id, id, { ...range, page }))
  return (
    <section className="flex flex-col gap-3" aria-labelledby="members-heading">
      <h2 id="members-heading" className="text-sm font-medium">
        Members
      </h2>
      <div className="max-w-sm">
        <DateRangeControl
          route="funnel"
          value={range}
          onChange={({ from, to }) => {
            setRange({ from, to })
            setSearch({})
          }}
        />
      </div>
      {size.error ? <ErrorState error={size.error} /> : null}
      <p className="text-2xl font-semibold" data-testid="cohort-size-headline">
        {size.data ? formatNumber(size.data.size, { compact: false }) : "—"}
      </p>
      {members.error ? <ErrorState error={members.error} /> : null}
      {members.isPending ? <Skeleton className="h-24 w-full max-w-sm" /> : null}
      {members.data ? (
        <>
          <ul className="flex max-w-sm flex-col text-sm" data-testid="members-list">
            {members.data.edges.map((edge) => (
              <li key={edge.cursor} className="border-b py-1">
                {edge.node}
              </li>
            ))}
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
