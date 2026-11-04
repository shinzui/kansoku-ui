import { type MetricQuerySearch, metricQuerySearchSchema, todayUtc } from "@kansoku-ui/api"
import { CHART_KINDS, type ChartKind } from "@kansoku-ui/charts"
import { z } from "zod"

export type FunnelQuerySearch = Extract<MetricQuerySearch, { route: "funnel" }>

export type FunnelState = FunnelQuerySearch & { kind?: ChartKind; showTiming?: boolean }

export const funnelSearchSchema = z.intersection(
  metricQuerySearchSchema.refine((query) => query.route === "funnel", {
    message: "a funnel tab holds a funnel query",
  }),
  z.object({
    kind: z.enum(CHART_KINDS).optional(),
    showTiming: z.boolean().optional(),
  }),
)

export function createDefaultFunnel(): FunnelState {
  const today = todayUtc()
  return {
    route: "funnel",
    from: today.subtract({ days: 30 }).toString(),
    to: today.toString(),
    filters: [],
    steps: ["", ""],
  }
}
