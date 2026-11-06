import { DEFAULT_RELAY_PAGE, isRatioDefinition } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Badge } from "@kansoku-ui/ui/components/badge"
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
import { Link, useNavigate } from "@tanstack/react-router"
import { useMemo } from "react"

import { parseKeyEvent } from "@/features/reports/key-events/convention"
import { KeyEventBadge } from "@/features/reports/key-events/key-event-control"
import { useConnection } from "@/lib/connection"
import { formatRelativeTime } from "@/lib/format"
import { links } from "@/lib/links"
import { definitionsQuery } from "@/lib/queries"
import { PageControls, pageFromSearch, type RelaySearch } from "@/lib/relay"

import { describeDefinition } from "./definition-schemas"

export function DefinitionsPage({ search }: { search: RelaySearch }) {
  const { active } = useConnection()
  const navigate = useNavigate()
  const page = useMemo(() => pageFromSearch(search), [search])
  const { data, error, isPending } = useQuery(definitionsQuery(active.id, page))
  const rows = data?.edges.map((edge) => edge.node) ?? []
  return (
    <div className="flex flex-col gap-4 p-4">
      <header className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Saved metrics</h1>
        <Link
          {...links.definitionNew()}
          className="rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground"
        >
          New definition
        </Link>
      </header>
      {error ? <ErrorState error={error} /> : null}
      {isPending ? <Skeleton className="h-40 w-full" /> : null}
      {data && rows.length === 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="definitions-empty">
          No saved metrics yet.
        </p>
      ) : null}
      {rows.length > 0 && data ? (
        <>
          <Table aria-label="Saved metrics" data-testid="definitions-table">
            <TableHeader>
              <TableHead id="name" isRowHeader>
                Name
              </TableHead>
              <TableHead id="kind">Kind</TableHead>
              <TableHead id="summary">Definition</TableHead>
              <TableHead id="updated">Updated</TableHead>
            </TableHeader>
            <TableBody>
              {rows.map((saved) => (
                <TableRow key={saved.id} id={saved.id}>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      <Link
                        {...links.definition(saved.id)}
                        className="underline underline-offset-2"
                      >
                        {saved.definition.name}
                      </Link>
                      <KeyEventBadge keyEvent={parseKeyEvent(saved) ?? undefined} />
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {isRatioDefinition(saved.definition) ? "ratio" : "simple"}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-96 truncate">{describeDefinition(saved)}</TableCell>
                  <TableCell>{formatRelativeTime(new Date(saved.updatedAt))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <PageControls
            pageInfo={data.pageInfo}
            size={page.first ?? page.last ?? DEFAULT_RELAY_PAGE}
            onPage={(next) => void navigate({ to: "/saved-metrics", search: next })}
          />
        </>
      ) : null}
    </div>
  )
}
