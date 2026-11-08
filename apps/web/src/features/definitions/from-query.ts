import { type FilterGroup, type MetricQuerySearch, metricQuerySearchSchema } from "@kansoku-ui/api"
import type { QueryGrain } from "@kansoku-ui/api"

import { type DefinitionFormValue, emptyComponent, emptyDefinition } from "./definition-schemas"

export type FromQuery =
  | { ok: true; value: DefinitionFormValue; dropped: string[] }
  | { ok: false; reason: string }

const DATE_RANGE_REASON = "The date range: definitions run over a range you choose at query time."
const COHORT_REASON = "definitions cannot group by cohort membership; add a cohort filter instead"

/** An `event_name` eq or in group names the events; every other group stays a filter. */
function splitEventFilter(filters: readonly FilterGroup[]) {
  const events: string[] = []
  const rest: FilterGroup[] = []
  for (const group of filters) {
    const terms = group.terms
    const naming = terms.every(
      (term) => term.dimension === "event_name" && (term.op === "eq" || term.op === "in"),
    )
    if (naming) {
      for (const term of terms) {
        for (const value of Array.isArray(term.value) ? term.value : [term.value]) {
          if (typeof value === "string") events.push(value)
        }
      }
    } else {
      rest.push(group)
    }
  }
  return { events, rest }
}

const ROUTE_OPTIONS = ["includeBots", "window", "measure", "aggregate", "attribution"] as const

const UNSUPPORTED =
  "This analysis cannot be saved as a metric definition: only event, page view, feature, revenue, organization, and custom metrics can be."

/** What a saved definition can hold of an exploration, and what it had to leave behind. */
export function definitionFromQuery(query: MetricQuerySearch): FromQuery {
  const base = emptyDefinition()
  const dropped: string[] = [DATE_RANGE_REASON]
  const values = query as unknown as Record<string, unknown>
  for (const option of ROUTE_OPTIONS) {
    if (values[option] !== undefined) dropped.push(`The ${option} option.`)
  }
  const { events: named, rest } = splitEventFilter(query.filters)
  const groupBy = (query.groupBy ?? []).filter((dimension) => {
    if (!dimension.startsWith("cohort:")) return true
    dropped.push(`Grouping by ${dimension}: ${COHORT_REASON}.`)
    return false
  })
  const grain: QueryGrain | "" = query.timeGrain ?? ""
  const simple = (
    fields: Partial<
      Pick<DefinitionFormValue, "eventNames" | "aggregation" | "aggregationProperty" | "quantile">
    >,
  ): FromQuery => ({
    ok: true,
    dropped,
    value: {
      ...base,
      ...emptyComponent(),
      filters: rest,
      groupBy,
      timeGrain: grain,
      ...fields,
    },
  })
  switch (query.route) {
    case "events":
    case "organizations":
      return simple({ eventNames: named })
    case "page-views":
      return simple({ eventNames: ["page_view"] })
    case "feature-adoption":
      return simple({ eventNames: ["feature_used"], aggregation: "unique_count" })
    case "revenue":
      return simple({
        eventNames: ["payment_completed"],
        aggregation: "sum",
        aggregationProperty: "amount",
      })
    case "custom": {
      if (query.metric) {
        return {
          ok: false,
          reason: "This exploration already runs the saved metric " + query.metric + ".",
        }
      }
      if (query.denominatorEvents) {
        return {
          ok: true,
          dropped,
          value: {
            ...base,
            kind: "ratio",
            numerator: {
              ...emptyComponent(),
              eventNames: query.events ?? [],
              aggregation: "unique_count",
              ...(query.property ? { aggregationProperty: query.property } : {}),
              filters: rest,
            },
            denominator: {
              ...emptyComponent(),
              eventNames: query.denominatorEvents,
              aggregation:
                query.denominatorAggregation === "ratio" ||
                query.denominatorAggregation === "percentile" ||
                !query.denominatorAggregation
                  ? "unique_count"
                  : query.denominatorAggregation,
              filters: rest,
            },
          },
        }
      }
      return simple({
        eventNames: query.events ?? named,
        aggregation:
          query.aggregation === "ratio" || !query.aggregation ? "count" : query.aggregation,
        aggregationProperty: query.property ?? "",
        ...(query.aggregation === "percentile" && query.quantile !== undefined
          ? { quantile: query.quantile }
          : {}),
      })
    }
    default:
      return { ok: false, reason: UNSUPPORTED }
  }
}

/** Reads the `from` search parameter; a malformed one is simply ignored. */
export function parseFromParameter(text: string | undefined): FromQuery | null {
  if (!text) return null
  try {
    const parsed = metricQuerySearchSchema.safeParse(JSON.parse(text))
    return parsed.success ? definitionFromQuery(parsed.data) : null
  } catch {
    return null
  }
}
