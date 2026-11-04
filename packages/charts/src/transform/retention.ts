import type { MetricPoint, MetricResult } from "@kansoku-ui/api"

import { groupValueLabel } from "../format"
import { dimensionsOf } from "../kinds"

export interface RetentionCell {
  cohort: string
  offset: number
  /** The retained count; null when the offset has not matured (it is absent, not zero). */
  value: number | null
  /** The share of the cohort's size at offset 0. */
  ratio: number | null
  point: MetricPoint | null
}

export interface RetentionMatrix {
  /** The extra grouping value; "" when the query was not grouped. */
  group: string
  cohorts: string[]
  offsets: number[]
  sizes: Record<string, number>
  cells: RetentionCell[]
}

/** One matrix per extra grouping value; a point kansoku omitted stays a blank cell. */
export function toRetentionMatrix(result: MetricResult): RetentionMatrix[] {
  const dimensions = dimensionsOf(result)
  const groups = new Map<string, MetricResult["points"]>()
  for (const point of result.points) {
    const label = dimensions.map((key) => groupValueLabel(point.group[key] ?? null)).join(" · ")
    groups.set(label, [...(groups.get(label) ?? []), point])
  }
  return [...groups].map(([group, points]) => {
    const present = new Map<string, MetricPoint>()
    const sizes: Record<string, number> = {}
    const cohorts = new Set<string>()
    const offsets = new Set<number>()
    for (const point of points) {
      const { group: keys, value } = point
      const cohort = keys.cohort ?? ""
      const offset = Number(keys.offset)
      cohorts.add(cohort)
      offsets.add(offset)
      present.set(`${cohort}|${offset}`, point)
      if (offset === 0) sizes[cohort] = value
    }
    const sortedCohorts = [...cohorts].toSorted()
    const sortedOffsets = [...offsets].toSorted((left, right) => left - right)
    const cells = sortedCohorts.flatMap((cohort) =>
      sortedOffsets.map((offset): RetentionCell => {
        const point = present.get(`${cohort}|${offset}`) ?? null
        const value = point?.value ?? null
        const size = sizes[cohort]
        return {
          cohort,
          offset,
          value,
          ratio: value === null || !size ? null : value / size,
          point,
        }
      }),
    )
    return { group, cohorts: sortedCohorts, offsets: sortedOffsets, sizes, cells }
  })
}
