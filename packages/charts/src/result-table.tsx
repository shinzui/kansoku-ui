import type { MetricPoint, MetricResult, TimeGrain } from "@kansoku-ui/api"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kansoku-ui/ui/components/table"
import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  useTable,
} from "@tanstack/react-table"
import { useMemo, useState } from "react"

import { formatBucket, formatValue, groupValueLabel, type ValueKind } from "./format"
import { groupKeysOf, keyLabel } from "./group-keys"

const features = tableFeatures({ rowSortingFeature, sortedRowModel: createSortedRowModel() })
const column = createColumnHelper<typeof features, MetricPoint>()

type Sortable = { getValue: (id: string) => unknown }
const byNumber = (left: Sortable, right: Sortable, id: string) =>
  Number(left.getValue(id)) - Number(right.getValue(id))
const byText = (left: Sortable, right: Sortable, id: string) =>
  String(left.getValue(id)).localeCompare(String(right.getValue(id)))

/** Rendering every row of a 10,000-point answer would stall the page; CSV export has them all. */
export const TABLE_ROW_LIMIT = 500

/** A result's exact values, one row per point: a table is always one click away. */
export function ResultTable({
  result,
  grain,
  valueKind = "count",
}: {
  result: MetricResult
  grain?: TimeGrain | undefined
  valueKind?: ValueKind
}) {
  const keys = useMemo(() => groupKeysOf(result), [result])
  const hasBuckets = useMemo(() => result.points.some((point) => point.bucket !== null), [result])
  const columns = useMemo(
    () => [
      ...(hasBuckets
        ? [
            column.accessor((point) => point.bucket ?? "", {
              id: "bucket",
              header: "Bucket",
              sortFn: byText,
            }),
          ]
        : []),
      ...keys.map((key) =>
        column.accessor((point) => groupValueLabel(point.group[key] ?? null), {
          id: `group:${key}`,
          header: keyLabel(key),
          sortFn: byText,
        }),
      ),
      column.accessor("value", { id: "value", header: "Value", sortFn: byNumber }),
    ],
    [keys, hasBuckets],
  )
  const [sorting, setSorting] = useState<SortingState>([])
  const table = useTable({
    features,
    columns: columns as never,
    data: result.points as MetricPoint[],
    state: { sorting },
    onSortingChange: setSorting,
  })
  const [current] = sorting
  const rows = table.getRowModel().rows
  const visible = rows.slice(0, TABLE_ROW_LIMIT)
  const headers = table.getHeaderGroups()[0]?.headers ?? []
  const columnIds = headers.map((header) => header.column.id)

  return (
    <div className="flex flex-col gap-1">
      <div className="max-h-[32rem] overflow-auto" data-testid="result-table">
        <Table
          aria-label={`${result.metric} values`}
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
          <TableHeader className="sticky top-0 bg-background">
            {headers.map((header, index) => (
              <TableHead
                key={header.id}
                id={header.column.id}
                allowsSorting
                {...(index === 0 ? { isRowHeader: true } : {})}
                className={header.column.id === "value" ? "text-right" : undefined}
              >
                {header.column.id === "value"
                  ? "Value"
                  : header.column.id === "bucket"
                    ? "Bucket"
                    : keyLabel(header.column.id.slice("group:".length))}
                {current?.id === header.column.id ? (current.desc ? " ↓" : " ↑") : ""}
              </TableHead>
            ))}
          </TableHeader>
          <TableBody>
            {visible.map((row) => (
              <TableRow key={row.id} id={row.id}>
                {columnIds.map((id) => (
                  <TableCell key={id} className={id === "value" ? "text-right" : undefined}>
                    {cellText(row.original as MetricPoint, id, grain, valueKind)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {rows.length > visible.length ? (
        <p className="text-xs text-muted-foreground" data-testid="table-truncated">
          Showing the first {visible.length} of {rows.length} rows; export a CSV for all of them.
        </p>
      ) : null}
    </div>
  )
}

function cellText(
  point: MetricPoint,
  id: string,
  grain: TimeGrain | undefined,
  valueKind: ValueKind,
): string {
  if (id === "value") return formatValue(point.value, valueKind)
  if (id === "bucket") return formatBucket(point.bucket, grain)
  return groupValueLabel(point.group[id.slice("group:".length)] ?? null)
}
