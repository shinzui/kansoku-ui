import { Input } from "@kansoku-ui/ui/components/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kansoku-ui/ui/components/table"
import { Link } from "@tanstack/react-router"
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  useTable,
} from "@tanstack/react-table"
import { useMemo, useState } from "react"

import { KeyEventBadge } from "@/features/reports/key-events/key-event-control"
import { useKeyEvents } from "@/features/reports/key-events/use-key-events"
import { links } from "@/lib/links"

import type { CatalogRow } from "./dimensions"

const features = tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel() })
const column = createColumnHelper<typeof features, CatalogRow>()

export function matchesCatalogSearch(row: CatalogRow, search: string): boolean {
  const needle = search.trim().toLowerCase()
  return (
    needle.length === 0 ||
    row.name.toLowerCase().includes(needle) ||
    row.propertyNames.some((property) => property.toLowerCase().includes(needle))
  )
}

/** The registered events: search by event or property name, sort by name or version. */
export function CatalogTable({ rows }: { rows: readonly CatalogRow[] }) {
  const [search, setSearch] = useState("")
  const { byEvent } = useKeyEvents()
  const [sorting, setSorting] = useState<SortingState>([])
  const visible = useMemo(
    () => rows.filter((row) => matchesCatalogSearch(row, search)),
    [rows, search],
  )
  const columns = useMemo(
    () => [
      column.accessor("name", {
        id: "name",
        header: "Event",
        sortFn: (left, right) =>
          (left.original as CatalogRow).name.localeCompare((right.original as CatalogRow).name),
      }),
      column.accessor("latestVersion", {
        id: "latestVersion",
        header: "Version",
        sortFn: (left, right) =>
          (left.original as CatalogRow).latestVersion -
          (right.original as CatalogRow).latestVersion,
      }),
    ],
    [],
  )
  const table = useTable({
    features,
    columns: columns as never,
    data: visible as CatalogRow[],
    state: { sorting },
    onSortingChange: setSorting,
  })
  const [current] = sorting
  return (
    <div className="flex flex-col gap-2">
      <Input
        aria-label="Search events"
        className="h-8 max-w-sm text-xs"
        placeholder="Search by event or property name"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <Table
        aria-label="Registered events"
        data-testid="catalog-table"
        {...(current
          ? {
              sortDescriptor: {
                column: current.id,
                direction: current.desc ? ("descending" as const) : ("ascending" as const),
              },
            }
          : {})}
        onSortChange={({ column: id, direction }) =>
          setSorting([{ id: String(id), desc: direction === "descending" }])
        }
      >
        <TableHeader>
          <TableHead id="name" isRowHeader allowsSorting>
            Event
          </TableHead>
          <TableHead id="latestVersion" allowsSorting>
            Version
          </TableHead>
          <TableHead id="keyEvent">Key event</TableHead>
          <TableHead id="versions">Versions</TableHead>
          <TableHead id="properties">Properties</TableHead>
          <TableHead id="note">Note</TableHead>
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => {
            const event = row.original as CatalogRow
            return (
              <TableRow key={event.name} id={event.name}>
                <TableCell>
                  <Link {...links.event(event.name)} className="underline underline-offset-2">
                    {event.name}
                  </Link>
                </TableCell>
                <TableCell>{event.latestVersion}</TableCell>
                <TableCell>
                  <KeyEventBadge keyEvent={byEvent.get(event.name)} />
                </TableCell>
                <TableCell>{event.versions}</TableCell>
                <TableCell>{event.properties}</TableCell>
                <TableCell className="max-w-96 truncate">{event.note}</TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">No events match this search.</p>
      ) : null}
    </div>
  )
}
