import { type MetricQuerySearch, metricQuerySearchSchema, todayUtc } from "@kansoku-ui/api"
import { CHART_KINDS, type ChartKind } from "@kansoku-ui/charts"
import { z } from "zod"

export type ExperimentView = "exposures" | "diagnostics" | "conversion" | "funnel"

export type ExperimentQuerySearch = Extract<
  MetricQuerySearch,
  { route: "experiments" | "experiments/conversion" | "experiments/funnel" }
>

export type ExperimentState = ExperimentQuerySearch & { view: ExperimentView; kind?: ChartKind }

const EXPERIMENT_ROUTES: ReadonlySet<string> = new Set([
  "experiments",
  "experiments/conversion",
  "experiments/funnel",
])

export const experimentSearchSchema = z.intersection(
  metricQuerySearchSchema.refine((query) => EXPERIMENT_ROUTES.has(query.route), {
    message: "an experiment tab holds an experiment query",
  }),
  z.object({
    view: z.enum(["exposures", "diagnostics", "conversion", "funnel"]),
    kind: z.enum(CHART_KINDS).optional(),
  }),
)

export function createDefaultExperiment(): ExperimentState {
  const today = todayUtc()
  return {
    view: "exposures",
    route: "experiments",
    from: today.subtract({ days: 30 }).toString(),
    to: today.toString(),
    timeGrain: "day",
    filters: [],
  }
}

/** Switches what the tab measures, keeping the experiment, dates, and filters. */
export function withView(state: ExperimentState, view: ExperimentView): ExperimentState {
  const common = {
    view,
    from: state.from,
    to: state.to,
    filters: state.filters,
    ...(state.groupBy ? { groupBy: state.groupBy } : {}),
    ...(state.kind ? { kind: state.kind } : {}),
  }
  const experiment = state.experiment ?? ""
  switch (view) {
    case "exposures":
      return {
        ...common,
        route: "experiments",
        timeGrain: "day",
        ...(experiment ? { experiment } : {}),
      }
    case "diagnostics":
      return {
        ...common,
        route: "experiments",
        measure: "diagnostics",
        timeGrain: "day",
        ...(experiment ? { experiment } : {}),
      }
    case "conversion":
      return { ...common, route: "experiments/conversion", experiment, event: "" }
    default:
      return { ...common, route: "experiments/funnel", experiment, steps: ["", ""] }
  }
}
