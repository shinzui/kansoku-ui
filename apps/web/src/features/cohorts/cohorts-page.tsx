import { type Cohort, DEFAULT_RELAY_PAGE } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { Switch } from "@kansoku-ui/ui/components/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kansoku-ui/ui/components/table"
import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table"
import { useMemo, useState } from "react"

import { useConnection } from "@/lib/connection"
import { formatNumber, formatRelativeTime } from "@/lib/format"
import { links } from "@/lib/links"
import { cohortSizeQuery, cohortsQuery } from "@/lib/queries"
import { PageControls, pageFromSearch, type RelaySearch } from "@/lib/relay"

import { CohortFormDialog } from "./cohort-form"
import { describeCohort } from "./cohort-schemas"
import { defaultCohortRange } from "./range"
import { TeamCohortAction } from "./team-cohort"

const features = tableFeatures({})
const column = createColumnHelper<typeof features, Cohort>()

function SizeCell({ id }: { id: string }) {
  const { active } = useConnection()
  const range = useMemo(() => defaultCohortRange(), [])
  const size = useQuery(cohortSizeQuery(active.id, id, range))
  if (size.error) return <span className="text-muted-foreground">—</span>
  if (!size.data) return <Skeleton className="h-4 w-8" />
  return <span data-testid="cohort-size">{formatNumber(size.data.size, { compact: false })}</span>
}

/** The cohorts of the active connection, one Relay page at a time, with the cursor in the URL. */
export function CohortsPage({ search }: { search: RelaySearch }) {
  const { active } = useConnection()
  const navigate = useNavigate()
  const page = useMemo(() => pageFromSearch(search), [search])
  const { data, error, isPending } = useQuery(cohortsQuery(active.id, page))
  const [showSizes, setShowSizes] = useState(true)
  const [creating, setCreating] = useState(false)
  const rows = useMemo(() => data?.edges.map((edge) => edge.node) ?? [], [data])
  const columns = useMemo(
    () => [
      column.accessor((cohort) => cohort.definition.name, { id: "name", header: "Name" }),
      column.accessor((cohort) => cohort.definition.kind, { id: "kind", header: "Kind" }),
    ],
    [],
  )
  const table = useTable({ features, columns: columns as never, data: rows })
  const newButton = (
    <Button size="sm" onPress={() => setCreating(true)}>
      New cohort
    </Button>
  )
  return (
    <div className="flex flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Cohorts</h1>
        <div className="flex gap-2">
          <TeamCohortAction />
          {newButton}
        </div>
      </header>
      {error ? <ErrorState error={error} /> : null}
      {isPending ? <Skeleton className="h-40 w-full" /> : null}
      {data && rows.length === 0 ? (
        <div className="flex flex-col items-start gap-2" data-testid="cohorts-empty">
          <p className="text-sm text-muted-foreground">
            No cohorts yet. A cohort names a set of identified users to filter or group by.
          </p>
        </div>
      ) : null}
      {data && rows.length > 0 ? (
        <>
          <Switch
            size="sm"
            className="self-start text-xs"
            isSelected={showSizes}
            onChange={setShowSizes}
          >
            Show sizes (last 30 days)
          </Switch>
          <Table aria-label="Cohorts" data-testid="cohorts-table">
            <TableHeader>
              <TableHead id="name" isRowHeader>
                Name
              </TableHead>
              <TableHead id="kind">Kind</TableHead>
              <TableHead id="summary">Definition</TableHead>
              {showSizes ? <TableHead id="size">Size</TableHead> : null}
              <TableHead id="updated">Updated</TableHead>
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.map((row) => {
                const cohort = row.original as Cohort
                return (
                  <TableRow key={cohort.id} id={cohort.id}>
                    <TableCell>
                      <Link {...links.cohort(cohort.id)} className="underline underline-offset-2">
                        {cohort.definition.name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{cohort.definition.kind}</Badge>
                    </TableCell>
                    <TableCell className="max-w-96 truncate">{describeCohort(cohort)}</TableCell>
                    {showSizes ? (
                      <TableCell>
                        <SizeCell id={cohort.id} />
                      </TableCell>
                    ) : null}
                    <TableCell>{formatRelativeTime(new Date(cohort.updatedAt))}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          <PageControls
            pageInfo={data.pageInfo}
            size={page.first ?? page.last ?? DEFAULT_RELAY_PAGE}
            onPage={(next) => void navigate({ to: "/cohorts", search: next })}
          />
        </>
      ) : null}
      <CohortFormDialog isOpen={creating} onOpenChange={setCreating} />
    </div>
  )
}
