import { type MetricQuerySearch, metricQuerySearchSchema, todayUtc } from "@kansoku-ui/api"
import { CHART_KINDS, type ChartKind } from "@kansoku-ui/charts"
import { z } from "zod"

export type RetentionQuerySearch = Extract<MetricQuerySearch, { route: "retention" }>

export type RetentionCurvesMode = "cohorts" | "segments"

export type RetentionState = RetentionQuerySearch & {
  kind?: ChartKind
  percent?: boolean
  /** What the curves view draws a line per, for a grouped query. */
  curves?: RetentionCurvesMode
  /** Which day-N a grouped trend shows. */
  trendOffset?: number
}

export const DEFAULT_OFFSETS = [1, 7, 14, 30]

export const retentionSearchSchema = z.intersection(
  metricQuerySearchSchema.refine((query) => query.route === "retention", {
    message: "a retention tab holds a retention query",
  }),
  z.object({
    kind: z.enum(CHART_KINDS).optional(),
    percent: z.boolean().optional(),
    curves: z.enum(["cohorts", "segments"]).optional(),
    trendOffset: z.number().int().min(1).max(365).optional(),
  }),
)

export function createDefaultRetention(): RetentionState {
  const today = todayUtc()
  return {
    route: "retention",
    from: today.subtract({ days: 30 }).toString(),
    to: today.toString(),
    timeGrain: "day",
    filters: [],
    days: DEFAULT_OFFSETS,
  }
}

/** Sorted, unique, within 1..365: what kansoku normalizes to. */
export function addOffset(offsets: readonly number[], offset: number): number[] {
  if (!Number.isInteger(offset) || offset < 1 || offset > 365) return [...offsets]
  return [...new Set([...offsets, offset])].toSorted((left, right) => left - right)
}
