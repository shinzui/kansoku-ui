import type { MetricQuery } from "./model"

/** The quantiles forms offer, in order; any other kansoku accepts still round-trips. */
export const QUANTILE_PRESETS: readonly number[] = [0.5, 0.75, 0.9, 0.95, 0.99]

/** "p75" for 0.75, "p99.9" for 0.999: the quantile as a percentile name, without float noise. */
export function percentileLabel(quantile: number): string {
  const percent = Math.round(quantile * 100 * 1000) / 1000
  return `p${String(percent)}`
}

/** Whether a query asks kansoku for an ad-hoc percentile (a saved metric's aggregation is unknown). */
export function isPercentileQuery(query: MetricQuery): boolean {
  return query.route === "custom" && !query.metric && query.aggregation === "percentile"
}
