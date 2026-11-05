import { createElement } from "react"

import type { ChartKindDefinition, KindComponentProps } from "../registry"
import { ResultTable } from "../result-table"
import { StatTile } from "../stat-tile"

function StatKind({ result, options, grain }: KindComponentProps) {
  return createElement(StatTile, { result, options, grain })
}

function TableKind({ result, grain, valueKind }: KindComponentProps) {
  return createElement(ResultTable, { result, grain, valueKind })
}

/** The two HTML kinds. A table is one click away from every answer, whatever its shape. */
export const valueKinds: ChartKindDefinition[] = [
  {
    id: "stat",
    label: "Stat",
    family: "values",
    order: { series: 900, single: 900 },
    component: StatKind,
  },
  {
    id: "table",
    label: "Table",
    family: "values",
    order: {
      empty: 1000,
      single: 1000,
      series: 1000,
      "grouped-series": 1000,
      values: 1000,
      measures: 1000,
      lifecycle: 1000,
      funnel: 1000,
      retention: 1000,
      paths: 1000,
      variants: 1000,
      "composed-metrics": 1000,
    },
    component: TableKind,
  },
]
