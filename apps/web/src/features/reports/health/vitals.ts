import type { Dimension, FilterGroup, MetricQuery, MetricResult, QueryGrain } from "@kansoku-ui/api"
import { percentileLabel } from "@kansoku-ui/api"
import { formatValue } from "@kansoku-ui/charts"
import { GaugeIcon } from "lucide-react"

import type { Breakdown, BreakdownColumn, BreakdownView } from "../breakdowns"
import { type ReportFigure, wholeRangeValue } from "../figures"
import type { Period } from "../search"
import { NOT_BOT } from "./errors"

export type VitalId = "LCP" | "INP" | "CLS" | "FCP" | "TTFB"

export interface Vital {
  /** The `metric` property kansoku-js stores on each `web_vital` event. */
  id: VitalId
  label: string
  valueKind: "milliseconds" | "decimal"
  /** A p75 at most this is good. */
  good: number
  /** A p75 above this is poor; between the two it needs improvement. */
  poor: number
}

/** Google's published Core Web Vitals boundaries, at the 75th percentile, in display order. */
export const VITALS: readonly Vital[] = [
  {
    id: "LCP",
    label: "Largest Contentful Paint",
    valueKind: "milliseconds",
    good: 2500,
    poor: 4000,
  },
  {
    id: "INP",
    label: "Interaction to Next Paint",
    valueKind: "milliseconds",
    good: 200,
    poor: 500,
  },
  { id: "CLS", label: "Cumulative Layout Shift", valueKind: "decimal", good: 0.1, poor: 0.25 },
  { id: "FCP", label: "First Contentful Paint", valueKind: "milliseconds", good: 1800, poor: 3000 },
  { id: "TTFB", label: "Time to First Byte", valueKind: "milliseconds", good: 800, poor: 1800 },
]

/** Vitals are reported at their 75th percentile. */
export const VITAL_QUANTILE = 0.75

export type VitalRating = "good" | "needs-improvement" | "poor"

export const RATING_LABELS: Record<VitalRating, string> = {
  good: "Good",
  "needs-improvement": "Needs improvement",
  poor: "Poor",
}

export function rateVital(vital: Vital, p75: number | null): VitalRating | null {
  if (p75 === null) return null
  if (p75 <= vital.good) return "good"
  if (p75 > vital.poor) return "poor"
  return "needs-improvement"
}

/** A page's p75 of one or two loads is those loads, not the page: fewer samples are left out. */
export const MIN_PAGE_SAMPLES = 5

/**
 * One vital's p75 or sample count over `web_vital`, through `/metrics/custom`. Both carry the same
 * filters (the report's, then the bot rule, the vital, and `prop:value:set`), so the count is
 * exactly the samples the percentile used (ADR-11).
 */
export function vitalQuery(
  period: Period,
  filters: FilterGroup[],
  vital: Vital,
  options: { measure: "p75" | "samples"; grain: QueryGrain; groupBy?: Dimension[] },
): MetricQuery {
  const groupBy = options.groupBy?.slice(0, 2) as [Dimension] | [Dimension, Dimension] | undefined
  return {
    route: "custom",
    events: ["web_vital"],
    ...(options.measure === "p75"
      ? { aggregation: "percentile", property: "value", quantile: VITAL_QUANTILE }
      : { aggregation: "count" }),
    ...period,
    timeGrain: options.grain,
    ...(groupBy && groupBy.length > 0 ? { groupBy } : {}),
    filters: [
      ...filters,
      NOT_BOT,
      { terms: [{ dimension: "prop:metric", op: "eq", value: vital.id }] },
      { terms: [{ dimension: "prop:value", op: "set" }] },
    ],
  }
}

/** Every `web_vital` sample in a period, under the report's filters: zero means none to show. */
export const allVitalSamplesQuery = (period: Period, filters: FilterGroup[]): MetricQuery => ({
  route: "custom",
  events: ["web_vital"],
  aggregation: "count",
  ...period,
  timeGrain: "none",
  filters: [...filters, NOT_BOT, { terms: [{ dimension: "prop:value", op: "set" }] }],
})

const EMPTY: MetricResult = { metric: "", points: [] }
const nth = (results: readonly MetricResult[], index: number) => results[index] ?? EMPTY

/** "Good · 1,204 samples", or "No samples" when kansoku has none to compute from. */
export function vitalCaption(vital: Vital, p75: number | null, samples: number | null): string {
  if (!samples) return "No samples"
  const rating = rateVital(vital, p75)
  const count = `${formatValue(samples, "count")} ${samples === 1 ? "sample" : "samples"}`
  return rating ? `${RATING_LABELS[rating]} · ${count}` : count
}

function vitalFigure(vital: Vital): ReportFigure {
  const p75 = (period: Period, filters: FilterGroup[], grain: QueryGrain) =>
    vitalQuery(period, filters, vital, { measure: "p75", grain })
  return {
    id: `vital-${vital.id.toLowerCase()}`,
    title: vital.id,
    note: percentileLabel(VITAL_QUANTILE),
    valueKind: vital.valueKind,
    population: "event",
    // The bucketed p75 is the sparkline; the headline is kansoku's p75 of the whole period, never
    // derived from the buckets (ADR-11); the count says how many samples it rests on.
    queries: (period, filters, grain) => [
      p75(period, filters, grain),
      p75(period, filters, "none"),
      vitalQuery(period, filters, vital, { measure: "samples", grain: "none" }),
    ],
    combine: (results) => {
      const headline = wholeRangeValue(nth(results, 1))
      return {
        series: nth(results, 0),
        headline,
        caption: `${vital.label} · ${vitalCaption(vital, headline, wholeRangeValue(nth(results, 2)))}`,
      }
    },
    explore: p75,
  }
}

export const VITAL_FIGURES: readonly ReportFigure[] = VITALS.map(vitalFigure)

/** The groups of a percentile answer whose paired count has at least `MIN_PAGE_SAMPLES`. */
export function withEnoughSamples(answer: MetricResult, samples: MetricResult): MetricResult {
  const enough = new Set(
    samples.points
      .filter((point) => point.value >= MIN_PAGE_SAMPLES)
      .map((point) => JSON.stringify(point.group)),
  )
  return {
    ...answer,
    points: answer.points.filter((point) => enough.has(JSON.stringify(point.group))),
  }
}

function slowestPagesView(vital: Vital): BreakdownView {
  // Whole-range answers per page: a percentile cannot be rebuilt from monthly buckets.
  const p75: BreakdownColumn = {
    label: `${vital.id} ${percentileLabel(VITAL_QUANTILE)}`,
    valueKind: vital.valueKind,
    population: "event",
    queries: (period, filters, dimension) => [
      vitalQuery(period, filters, vital, { measure: "p75", grain: "none", groupBy: [dimension] }),
      vitalQuery(period, filters, vital, {
        measure: "samples",
        grain: "none",
        groupBy: [dimension],
      }),
    ],
    reduce: ([answer, samples]) => withEnoughSamples(answer ?? EMPTY, samples ?? EMPTY),
  }
  const count: BreakdownColumn = {
    label: "Samples",
    valueKind: "count",
    population: "event",
    queries: (period, filters, dimension) => [
      vitalQuery(period, filters, vital, {
        measure: "samples",
        grain: "none",
        groupBy: [dimension],
      }),
    ],
    reduce: ([samples]) => withEnoughSamples(samples ?? EMPTY, samples ?? EMPTY),
  }
  return {
    id: vital.id.toLowerCase(),
    label: vital.id,
    dimension: "route",
    valueHeader: "Page",
    columns: [p75, count],
    emptyNotice: `No pages have at least ${MIN_PAGE_SAMPLES} ${vital.id} samples in this period yet.`,
  }
}

const vitalOf = (id: VitalId) => VITALS.find((vital) => vital.id === id) as Vital
const goodText = (id: VitalId) => `${id} ${formatValue(vitalOf(id).good, vitalOf(id).valueKind)}`

export const SLOWEST_PAGES: Breakdown = {
  id: "slowest-pages",
  title: "Slowest pages",
  icon: GaugeIcon,
  subtitle: `75th percentile per page, at least ${MIN_PAGE_SAMPLES} samples; good is at most ${goodText("LCP")}, ${goodText("INP")}, ${goodText("CLS")}`,
  views: (["LCP", "INP", "CLS"] as const).map((id) => slowestPagesView(vitalOf(id))),
}
