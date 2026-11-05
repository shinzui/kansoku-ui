import type { MetricPoint, MetricResult, Reduction } from "@kansoku-ui/api"

import { groupValueLabel, parseBucket } from "../format"
import { dimensionsOf } from "../group-keys"
import { reduceResult } from "./reduce"

const OTHER = "(other)"
const DEFAULT_TOP_GROUPS = 12
const DEFAULT_TOP_STEPS = 8

export interface TreemapDatum {
  id: string
  parentId: string | null
  label: string
  /** The first dimension's label, which decides a tile's colour. */
  top: string
  /** Null for a parent, whose size is its children's. */
  value: number | null
  /** A leaf's part of the total. */
  share: number
}

export interface Treemap {
  nodes: TreemapDatum[]
  total: number
  /** Groups with no positive value, which an area cannot show. */
  dropped: number
}

interface Leaf {
  top: string
  second: string | null
  value: number
}

const ROOT = "root"

/**
 * A root, the first dimension's values, and a leaf per group. Ids come from positions, never text,
 * because values such as `/pricing` contain the characters a path delimiter would use.
 */
export function toTreemap(
  result: MetricResult,
  reduction: Reduction,
  topN: number | null = DEFAULT_TOP_GROUPS,
): Treemap {
  const [firstKey, secondKey] = dimensionsOf(result)
  if (firstKey === undefined) return { nodes: [], total: 0, dropped: 0 }
  const reduced = result.points.some((point) => point.bucket !== null)
    ? reduceResult(result, reduction).points
    : result.points
  const positive: Leaf[] = reduced.flatMap((point) =>
    point.value > 0
      ? [
          {
            top: groupValueLabel(point.group[firstKey] ?? null),
            second:
              secondKey === undefined ? null : groupValueLabel(point.group[secondKey] ?? null),
            value: point.value,
          },
        ]
      : [],
  )
  const dropped = reduced.length - positive.length
  const totals = new Map<string, number>()
  for (const leaf of positive) totals.set(leaf.top, (totals.get(leaf.top) ?? 0) + leaf.value)
  const ranked = [...totals].toSorted(([, left], [, right]) => right - left).map(([top]) => top)
  const kept = new Set(topN === null ? ranked : ranked.slice(0, topN))
  const folded = positive.filter((leaf) => !kept.has(leaf.top))
  const leaves = [
    ...positive.filter((leaf) => kept.has(leaf.top)),
    ...(folded.length > 0
      ? [{ top: OTHER, second: null, value: folded.reduce((sum, leaf) => sum + leaf.value, 0) }]
      : []),
  ]
  const total = leaves.reduce((sum, leaf) => sum + leaf.value, 0)
  const tops = [...new Set(leaves.map((leaf) => leaf.top))]
  const nested = secondKey !== undefined
  const nodes: TreemapDatum[] = [
    { id: ROOT, parentId: null, label: "", top: "", value: null, share: 1 },
    ...(nested
      ? tops.map((top, index) => ({
          id: String(index),
          parentId: ROOT,
          label: top,
          top,
          value: null,
          share: 0,
        }))
      : []),
    ...leaves.map((leaf, index) => {
      const topIndex = tops.indexOf(leaf.top)
      return {
        id: nested ? `${topIndex}.${index}` : String(index),
        parentId: nested ? String(topIndex) : ROOT,
        label: leaf.second ?? leaf.top,
        top: leaf.top,
        value: leaf.value,
        share: total === 0 ? 0 : leaf.value / total,
      }
    }),
  ]
  return { nodes, total, dropped }
}

export type LifecycleStatus = "new" | "returning" | "resurrecting" | "dormant"

export interface LifecycleRow {
  rowKey: string
  bucket: string
  date: Date
  status: string
  /** Kansoku's count, always what a person reads. */
  value: number
  /** The position only: dormant users hang below the axis because they are a loss. */
  signed: number
  point: MetricPoint
}

export interface LifecycleNet {
  rowKey: string
  bucket: string
  date: Date
  net: number
  point: null
}

const valueOfStatus = (rows: readonly LifecycleRow[], status: LifecycleStatus) =>
  rows.find((row) => row.status === status)?.value ?? 0

/** Each status per day, and how many joined less how many left. */
export function toLifecycle(result: MetricResult): { rows: LifecycleRow[]; net: LifecycleNet[] } {
  const rows = result.points.flatMap((point): LifecycleRow[] =>
    point.bucket === null
      ? []
      : [
          {
            rowKey: `${point.group.status}|${point.bucket}`,
            bucket: point.bucket,
            date: parseBucket(point.bucket),
            status: point.group.status ?? "",
            value: point.value,
            signed: point.group.status === "dormant" ? -point.value : point.value,
            point,
          },
        ],
  )
  const byBucket = new Map<string, LifecycleRow[]>()
  for (const row of rows) byBucket.set(row.bucket, [...(byBucket.get(row.bucket) ?? []), row])
  const net = [...byBucket]
    .toSorted(([left], [right]) => parseBucket(left).getTime() - parseBucket(right).getTime())
    .map(([bucket, day]) => ({
      rowKey: `net|${bucket}`,
      bucket,
      date: parseBucket(bucket),
      net:
        valueOfStatus(day, "new") +
        valueOfStatus(day, "resurrecting") -
        valueOfStatus(day, "dormant"),
      point: null,
    }))
  return { rows, net }
}

export interface WaterfallRow {
  key: string
  label: string
  start: number
  end: number
  delta: number
  kind: "increase" | "decrease" | "total"
}

const step = (label: string, start: number, delta: number): WaterfallRow => ({
  key: label,
  label,
  start,
  end: start + delta,
  delta,
  kind: delta >= 0 ? "increase" : "decrease",
})

const total = (label: string, value: number): WaterfallRow => ({
  key: label,
  label,
  start: 0,
  end: value,
  delta: value,
  kind: "total",
})

/** New plus resurrecting minus dormant. Returning users neither join nor leave. */
export function lifecycleWaterfall(result: MetricResult): WaterfallRow[] {
  const sumOf = (status: LifecycleStatus) =>
    result.points
      .filter((point) => point.group.status === status)
      .reduce((sum, point) => sum + point.value, 0)
  const joined = step("New", 0, sumOf("new"))
  const back = step("Resurrecting", joined.end, sumOf("resurrecting"))
  const left = step("Dormant", back.end, -sumOf("dormant"))
  return [joined, back, left, total("Net change", left.end)]
}

/** The previous total, one step per group's change, and the current total, which they add up to. */
export function contributionWaterfall(
  result: MetricResult,
  previous: MetricResult,
  topN: number | null = DEFAULT_TOP_STEPS,
): WaterfallRow[] {
  const [dimension = ""] = dimensionsOf(result)
  const valuesOf = (answer: MetricResult) =>
    new Map(
      reduceResult(answer, "sum").points.map((point) => [
        groupValueLabel(point.group[dimension] ?? null),
        point.value,
      ]),
    )
  const now = valuesOf(result)
  const before = valuesOf(previous)
  const sum = (values: Map<string, number>) =>
    [...values.values()].reduce((running, value) => running + value, 0)
  // A group absent from one period is zero there: it appeared, or it went away.
  const changes = [...new Set([...now.keys(), ...before.keys()])]
    .map((label) => ({ label, delta: (now.get(label) ?? 0) - (before.get(label) ?? 0) }))
    .toSorted(
      (left, right) =>
        Math.abs(right.delta) - Math.abs(left.delta) || left.label.localeCompare(right.label),
    )
  const kept = topN === null ? changes : changes.slice(0, topN)
  const rest = topN === null ? [] : changes.slice(topN)
  const steps =
    rest.length > 0
      ? [...kept, { label: OTHER, delta: rest.reduce((running, one) => running + one.delta, 0) }]
      : kept
  const rows = [total("Previous", sum(before))]
  let running = sum(before)
  for (const { label, delta } of steps) {
    rows.push(step(label, running, delta))
    running += delta
  }
  rows.push(total("Current", sum(now)))
  return rows
}
