import { type MetricQuerySearch, metricQuerySearchSchema, todayUtc } from "@kansoku-ui/api"
import { CHART_KINDS, type ChartKind } from "@kansoku-ui/charts"
import { z } from "zod"

export type PathsQuerySearch = Extract<MetricQuerySearch, { route: "paths" }>

export type PathsState = PathsQuerySearch & { kind?: ChartKind }

export const pathsSearchSchema = z.intersection(
  metricQuerySearchSchema.refine((query) => query.route === "paths", {
    message: "a paths tab holds a paths query",
  }),
  z.object({ kind: z.enum(CHART_KINDS).optional() }),
)

export function createDefaultPaths(): PathsState {
  const today = todayUtc()
  return {
    route: "paths",
    from: today.subtract({ days: 30 }).toString(),
    to: today.toString(),
    filters: [],
    steps: 5,
    top: 10,
  }
}

/** Moves the anchor between `start` and `end`, keeping its value. */
export function withDirection(state: PathsState, direction: "forward" | "backward"): PathsState {
  const anchor = state.start ?? state.end
  const { start: _start, end: _end, ...rest } = state
  if (anchor === undefined) return rest as PathsState
  return (
    direction === "forward" ? { ...rest, start: anchor } : { ...rest, end: anchor }
  ) as PathsState
}
