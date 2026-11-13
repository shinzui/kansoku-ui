import type { MetricResult } from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kansoku-ui/ui/components/table"
import { CheckIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { METRIC_PART_KEY } from "./compose"
import { formatValue, groupValueLabel, type ValueKind } from "./format"
import { keyLabel } from "./group-keys"

export interface RankedColumn {
  /** The label of the composed part this column shows. */
  label: string
  valueKind: ValueKind
}

export interface RankedRow {
  value: string | null
  /** One per column, in column order; null where that part has no value for the row. */
  cells: (number | null)[]
}

export const RANKED_DEFAULT_LIMIT = 8
/** "Show all" stops here: a ranked table is a summary, and the explorer has the rest. */
export const RANKED_SHOW_ALL_LIMIT = 100

/**
 * One row per value of `dimension`, one cell per column, from a composed answer whose parts are
 * already reduced to one point per group. Sorted by the first column, descending, with rows absent
 * from it last.
 */
export function rankedRows(
  result: MetricResult,
  dimension: string,
  columns: readonly RankedColumn[],
  rowOrder?: (left: string | null, right: string | null) => number,
): RankedRow[] {
  const index = new Map(columns.map((column, at) => [column.label, at]))
  const rows = new Map<string, RankedRow>()
  for (const point of result.points) {
    const at = index.get(point.group[METRIC_PART_KEY] ?? "")
    if (at === undefined) continue
    const value = point.group[dimension] ?? null
    const key = value === null ? "\u0000null" : value
    const row = rows.get(key) ?? { value, cells: columns.map(() => null) }
    row.cells[at] = point.value
    rows.set(key, row)
  }
  if (rowOrder)
    return [...rows.values()].toSorted((left, right) => rowOrder(left.value, right.value))
  return [...rows.values()].toSorted((left, right) => {
    const a = left.cells[0] ?? null
    const b = right.cells[0] ?? null
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1
    return b - a
  })
}

/** A row's share of the column's largest value, as a percentage width for its bar. */
export function shareWidth(value: number | null, max: number): number {
  if (value === null || max <= 0 || value <= 0) return 0
  return Math.min(100, (value / max) * 100)
}

/**
 * A ranked summary of one dimension: its values down the side, one column per answer, sorted by
 * the first, with a bar behind each value showing its first-column share of the largest. A value an
 * answer lacks shows "—" rather than zero. `rowHref` turns each row into a link. `isSelected` marks
 * the rows a page is filtered to; `rowOrder` sorts by value instead of by the first column (a
 * numeric dimension reads in its own order).
 */
export function RankedTable({
  result,
  dimension,
  columns,
  valueLabel = groupValueLabel,
  valueHeader,
  limit = RANKED_DEFAULT_LIMIT,
  rowHref,
  isSelected,
  rowOrder,
  ariaLabel,
}: {
  result: MetricResult
  dimension: string
  columns: readonly RankedColumn[]
  valueLabel?: (value: string | null) => string
  valueHeader?: string
  limit?: number
  /** A path the row navigates to, through the application's router. */
  rowHref?: (value: string | null) => string
  isSelected?: (value: string | null) => boolean
  rowOrder?: (left: string | null, right: string | null) => number
  ariaLabel: string
}) {
  const rows = useMemo(
    () => rankedRows(result, dimension, columns, rowOrder),
    [result, dimension, columns, rowOrder],
  )
  const [all, setAll] = useState(false)
  const visible = rows.slice(0, all ? RANKED_SHOW_ALL_LIMIT : limit)
  const max = rows.reduce((top, row) => Math.max(top, row.cells[0] ?? 0), 0)
  return (
    <div className="@container/ranked flex flex-col gap-1" data-testid="ranked-table">
      <Table aria-label={ariaLabel}>
        <TableHeader>
          <TableHead isRowHeader className="w-full">
            {valueHeader ?? keyLabel(dimension)}
          </TableHead>
          {columns.map((column) => (
            // In a narrow table the headers wrap ("Session / length"), so four columns fit half a page.
            <TableHead
              key={column.label}
              className="h-auto py-2 text-right @max-lg/ranked:whitespace-normal"
            >
              {column.label}
            </TableHead>
          ))}
        </TableHeader>
        <TableBody>
          {visible.map((row) => {
            const id = row.value === null ? "\u0000null" : row.value
            const selected = isSelected?.(row.value) ?? false
            return (
              <TableRow
                key={id}
                id={id}
                data-testid="ranked-row"
                {...(selected ? { "data-active": "true" } : {})}
                className={selected ? "bg-primary/5 font-medium" : undefined}
                {...(rowHref ? { href: rowHref(row.value) } : {})}
              >
                <TableCell className="relative max-w-48">
                  <span
                    aria-hidden
                    data-testid="share-bar"
                    className="absolute inset-y-1 left-0 rounded-sm bg-primary/10"
                    style={{ width: `${shareWidth(row.cells[0] ?? null, max)}%` }}
                  />
                  {/* A long label (an error message) is clipped; its title holds the whole text. */}
                  <span
                    className="relative flex items-center gap-1.5"
                    title={valueLabel(row.value)}
                  >
                    {selected ? (
                      <CheckIcon aria-label="Filtered to" className="size-3.5 shrink-0" />
                    ) : null}
                    <span className="truncate">{valueLabel(row.value)}</span>
                  </span>
                </TableCell>
                {row.cells.map((cell, at) => {
                  const column = columns[at] as RankedColumn
                  return (
                    <TableCell key={column.label} className="text-right tabular-nums">
                      {formatValue(cell, column.valueKind)}
                    </TableCell>
                  )
                })}
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {rows.length > limit ? (
        <Button size="xs" variant="ghost" className="self-start" onPress={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${Math.min(rows.length, RANKED_SHOW_ALL_LIMIT)}`}
        </Button>
      ) : null}
    </div>
  )
}
