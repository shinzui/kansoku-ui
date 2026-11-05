import type { MetricResult, Reduction } from "@kansoku-ui/api"

import { METRIC_PART_KEY, splitParts } from "../compose"
import type { ValueKind } from "../format"
import { groupValueLabel } from "../format"
import { dimensionsOf } from "../group-keys"
import type { ChartOptions } from "../options"
import { reduceResult } from "./reduce"

export interface ScatterRow {
  key: string
  label: string
  x: number
  y: number
}

export interface ScatterAxis {
  axisLabel: string
  valueKind: ValueKind
}

export interface Scatter {
  rows: ScatterRow[]
  /** Group values present in only one of the two metrics, which cannot be placed. */
  dropped: number
  x: ScatterAxis
  y: ScatterAxis
}

const MINIMUM_ROWS = 3

function valuesByGroup(result: MetricResult, dimension: string, reduction: Reduction) {
  return new Map(
    reduceResult(result, reduction).points.map((point) => [
      groupValueLabel(point.group[dimension] ?? null),
      point.value,
    ]),
  )
}

/** Two metrics joined on one dimension's values, each reduced by its own rule over the range. */
export function toScatter(result: MetricResult, partMeta: ChartOptions["partMeta"] = {}): Scatter {
  const [first, second] = splitParts(result, METRIC_PART_KEY)
  const [dimension = ""] = dimensionsOf(result)
  const axisOf = (label: string | undefined): ScatterAxis => {
    const meta = label === undefined ? undefined : partMeta[label]
    return { axisLabel: meta?.axisLabel ?? label ?? "", valueKind: meta?.valueKind ?? "count" }
  }
  const x = axisOf(first?.label)
  const y = axisOf(second?.label)
  if (!first || !second) return { rows: [], dropped: 0, x, y }
  const xs = valuesByGroup(first.result, dimension, partMeta[first.label]?.reduction ?? "sum")
  const ys = valuesByGroup(second.result, dimension, partMeta[second.label]?.reduction ?? "sum")
  const rows = [...xs].flatMap(([label, value]): ScatterRow[] => {
    const other = ys.get(label)
    return other === undefined ? [] : [{ key: label, label, x: value, y: other }]
  })
  return { rows, dropped: new Set([...xs.keys(), ...ys.keys()]).size - rows.length, x, y }
}

/** Exactly two metrics and one dimension, with enough points to show a relationship. */
export function isScatterable(result: MetricResult): boolean {
  if (dimensionsOf(result).length !== 1) return false
  if (splitParts(result, METRIC_PART_KEY).length !== 2) return false
  return toScatter(result).rows.length >= MINIMUM_ROWS
}
