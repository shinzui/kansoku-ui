import type { FilterGroup, MetricQuery, MetricResult } from "@kansoku-ui/api"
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

/** One key event: the share of visitors who did it (exact over the period), and people per day. */
export function keyEventFigure(keyEvent: KeyEvent): ReportFigure {
  const conversion = keyEvent.role === "conversion"
  return {
    id: `key-${keyEvent.event}`,
    title: keyEvent.event,
    valueKind: "ratio",
    population: "conversion",
    icon: conversion ? FlagIcon : StarIcon,
    iconLabel: conversion ? "Conversion goal" : "Important event",
    queries: (period, filters) => [
      // A saved ratio is unbucketed: kansoku answers one value over the whole range.
      { route: "custom", metric: keyEvent.metricName, ...period, filters },
      dailyPeopleQuery([keyEvent.event], period, filters),
    ],
    combine: (results) => {
      const daily = results[1] ?? EMPTY
      return {
        series: daily,
        headline: ratioValue(results[0]),
        caption: caption("of visitors", daily),
      }
    },
    explore: (period, filters) => dailyPeopleQuery([keyEvent.event], period, filters),
  }
}

/** The share of visitors who reached any conversion goal, with the people who did per day. */
export function convertedFigure(goals: readonly string[]): ReportFigure {
  return {
    id: "key-converted",
    title: "Converted",
    valueKind: "ratio",
    population: "conversion",
    icon: TargetIcon,
    iconLabel: "Any conversion goal",
    queries: (period, filters) => [
      {
        route: "custom",
        events: [...goals],
        // A unique-count numerator over unique page viewers (kansoku's default denominator count).
        aggregation: "ratio",
        denominatorEvents: [VISITOR_EVENT],
        ...period,
        filters,
      },
      dailyPeopleQuery(goals, period, filters),
    ],
    combine: (results) => {
      const daily = results[1] ?? EMPTY
      return {
        series: daily,
        headline: ratioValue(results[0]),
        caption: caption("of visitors reached a goal", daily),
      }
    },
    explore: (period, filters) => dailyPeopleQuery(goals, period, filters),
  }
}

/** "Converted" first when there is a goal, then one figure per key event in their order. */
export function keyEventFigures(keyEvents: readonly KeyEvent[]): ReportFigure[] {
  const goals = keyEvents.filter((keyEvent) => keyEvent.role === "conversion")
  return [
    ...(goals.length > 0 ? [convertedFigure(goals.map((goal) => goal.event))] : []),
    ...keyEvents.map(keyEventFigure),
  ]
}
