import type { Dimension, FilterGroup, MetricQuery, MetricResult } from "@kansoku-ui/api"
import { headlineOf } from "@kansoku-ui/charts"
import { FlagIcon, StarIcon, TargetIcon } from "lucide-react"

import { type ReportFigure, wholeNumber } from "../figures"
import type { Period } from "../search"
import { type KeyEvent, VISITOR_EVENT } from "./convention"

const EMPTY: MetricResult = { metric: "", points: [] }

/** The one unbucketed value of a ratio, or null when kansoku answered nothing. */
export function ratioValue(result: MetricResult | undefined): number | null {
  return result?.points[0]?.value ?? null
}

/** Unique people per day who did any of `events`: the sparkline under each key-event tile. */
export const dailyPeopleQuery = (
  events: readonly string[],
  period: Period,
  filters: FilterGroup[],
): MetricQuery => ({
  route: "custom",
  events: [...events],
  aggregation: "unique_count",
  ...period,
  // Always daily, so the caption can say how many people on an average day.
  timeGrain: "day",
  filters,
})

function caption(share: string, daily: MetricResult): string {
  const average = wholeNumber(headlineOf(daily, { statAggregate: "average" }))
  if (average === null) return share
  return `${share} · ${average.toLocaleString("en-US")} ${average === 1 ? "person" : "people"} on an average day`
}

/**
 * The dimension a filtered key-event question groups by: kansoku's acquisition route is always
 * grouped, and grouping by a dimension a filter fixes leaves one group, whose rate is exact over
 * the filtered visitors. Report filters are one term each.
 */
function groupingOf(filters: readonly FilterGroup[]): Dimension | undefined {
  const [first] = filters
  const term = first?.terms[0]
  return term && "dimension" in term ? (term.dimension as Dimension) : undefined
}

/**
 * Under report filters, people credited to their first visit in the period that the filters select
 * (kansoku's acquisition conversions, IR-5): the rate over the whole period, or the people who
 * converted per day of their visit. Conversions sent later or from a server still count.
 */
export const acquisitionConversionQuery = (
  events: readonly string[],
  measure: "conversion_rate" | "converted_users",
  period: { from: MetricQuery["from"]; to: MetricQuery["to"] },
  filters: FilterGroup[],
  dimension: Dimension,
): MetricQuery => ({
  route: "acquisition",
  measure,
  conversionEvents: [...events],
  ...period,
  timeGrain: measure === "conversion_rate" ? "none" : "day",
  groupBy: [dimension],
  filters,
})

/** An answer with its one group's key dropped, so a sparkline draws it as one series. */
function ungrouped(result: MetricResult): MetricResult {
  return { ...result, points: result.points.map((point) => ({ ...point, group: {} })) }
}

/** "of these visitors · 120 converted": the people credited to the filtered visits. */
function filteredCaption(share: string, converted: MetricResult): string {
  const total = headlineOf(converted, { statAggregate: "sum" })
  if (total === null) return share
  return `${share} · ${total.toLocaleString("en-US")} ${total === 1 ? "person" : "people"}`
}

const isAcquisition = (result: MetricResult | undefined) => result?.metric === "acquisition"

/**
 * One key-event figure over `events`: unfiltered, `unfiltered` (a saved or ad-hoc ratio over
 * page viewers) with the daily people; filtered, the acquisition conversion rate and the people
 * converted per day.
 */
function conversionFigure(
  base: Pick<ReportFigure, "id" | "title" | "icon" | "iconLabel">,
  events: readonly string[],
  unfiltered: (
    period: { from: MetricQuery["from"]; to: MetricQuery["to"] },
    filters: FilterGroup[],
  ) => MetricQuery,
  shares: { visitors: string; filtered: string },
): ReportFigure {
  return {
    ...base,
    valueKind: "ratio",
    population: "conversion",
    queries: (period, filters) => {
      const dimension = groupingOf(filters)
      return dimension === undefined
        ? [unfiltered(period, filters), dailyPeopleQuery(events, period, filters)]
        : [
            acquisitionConversionQuery(events, "conversion_rate", period, filters, dimension),
            acquisitionConversionQuery(events, "converted_users", period, filters, dimension),
          ]
    },
    combine: (results) => {
      const second = results[1] ?? EMPTY
      if (isAcquisition(results[0])) {
        const people = ungrouped(second)
        return {
          series: people,
          headline: ratioValue(results[0]),
          caption: filteredCaption(shares.filtered, people),
        }
      }
      return {
        series: second,
        headline: ratioValue(results[0]),
        caption: caption(shares.visitors, second),
      }
    },
    explore: (period, filters) => {
      const dimension = groupingOf(filters)
      return dimension === undefined
        ? dailyPeopleQuery(events, period, filters)
        : acquisitionConversionQuery(events, "converted_users", period, filters, dimension)
    },
  }
}

/** One key event: the share of visitors who did it (exact over the period), and people per day. */
export function keyEventFigure(keyEvent: KeyEvent): ReportFigure {
  const conversion = keyEvent.role === "conversion"
  return conversionFigure(
    {
      id: `key-${keyEvent.event}`,
      title: keyEvent.event,
      icon: conversion ? FlagIcon : StarIcon,
      iconLabel: conversion ? "Conversion goal" : "Important event",
    },
    [keyEvent.event],
    // A saved ratio is unbucketed: kansoku answers one value over the whole range.
    (period, filters) => ({ route: "custom", metric: keyEvent.metricName, ...period, filters }),
    { visitors: "of visitors", filtered: "of these visitors" },
  )
}

/** The share of visitors who reached any conversion goal, with the people who did per day. */
export function convertedFigure(goals: readonly string[]): ReportFigure {
  return conversionFigure(
    { id: "key-converted", title: "Converted", icon: TargetIcon, iconLabel: "Any conversion goal" },
    goals,
    (period, filters) => ({
      route: "custom",
      events: [...goals],
      // A unique-count numerator over unique page viewers (kansoku's default denominator count).
      aggregation: "ratio",
      denominatorEvents: [VISITOR_EVENT],
      ...period,
      filters,
    }),
    { visitors: "of visitors reached a goal", filtered: "of these visitors reached a goal" },
  )
}

/** "Converted" first when there is a goal, then one figure per key event in their order. */
export function keyEventFigures(keyEvents: readonly KeyEvent[]): ReportFigure[] {
  const goals = keyEvents.filter((keyEvent) => keyEvent.role === "conversion")
  return [
    ...(goals.length > 0 ? [convertedFigure(goals.map((goal) => goal.event))] : []),
    ...keyEvents.map(keyEventFigure),
  ]
}
