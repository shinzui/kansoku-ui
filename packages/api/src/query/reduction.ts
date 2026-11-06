import type { MetricQuery } from "./model"

/** How a bucketed answer collapses to one number per group over a range. */
export type Reduction = "sum" | "average" | "last"

function isAdditive(query: MetricQuery): boolean {
  switch (query.route) {
    case "events":
    case "page-views":
    case "revenue":
      return true
    case "sessions":
      return query.measure === undefined || query.measure === "count"
    case "acquisition":
      // Each converting person is assigned to exactly one visit, so converted users add up too.
      return (
        query.measure === undefined ||
        query.measure === "sessions" ||
        query.measure === "converted_users"
      )
    case "custom":
      // A saved metric's aggregation is not in the query, so nothing can be assumed of it.
      return (
        query.metric === undefined && (query.aggregation === "count" || query.aggregation === "sum")
      )
    default:
      return false
  }
}

/**
 * One rule for every chart that reduces a series. Summing daily unique users, or averaging totals,
 * would produce a number kansoku never answered. A rolling window's last value already covers the
 * window, so it is neither summed nor averaged.
 */
export function reductionOf(query: MetricQuery): Reduction {
  if (isAdditive(query)) return "sum"
  if (query.route === "users" && (query.window === "rolling7" || query.window === "rolling30")) {
    return "last"
  }
  return "average"
}

/** True only where each event or session falls in exactly one group value. */
export function isAdditiveAcrossGroups(query: MetricQuery): boolean {
  return isAdditive(query)
}
