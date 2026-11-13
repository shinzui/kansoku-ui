import type { CalendarDate } from "@internationalized/date"
import {
  acceptsWholeRange,
  alignRetentionQuery,
  type MetricQuery,
  type MetricResult,
  rangePreset,
  reductionOf,
  type RetentionPeriod,
  retentionPeriodOf,
  type SavedAnalysis,
} from "@kansoku-ui/api"
import {
  cohortLabel,
  formatValue,
  groupValueLabel,
  pooledCurve,
  type PreviewForm,
  toFunnelSteps,
  toRetentionMatrix,
  toRetentionSummary,
  toSeries,
  type ValueKind,
} from "@kansoku-ui/charts"

import { isCoveredRoute, routeCapabilities, valueKindFor } from "@/features/explore/routes"
import { queryOfState } from "@/features/explore/search"

import { type AnalysisRange, decodeAnalysis } from "./document"

export interface PreviewSummary {
  headline: string
  caption: string
}

export type PreviewPlan =
  | { ok: false; reason: string }
  | {
      ok: true
      form: PreviewForm
      /** The bucketed answer the chart draws. */
      query: MetricQuery
      /** The same query over the whole range, when its single value is the honest headline. */
      total?: MetricQuery
      summarize: (main: MetricResult, total?: MetricResult) => PreviewSummary
    }

/** At least a week back, the usual "is it sticking" question. */
const RETENTION_HEADLINE_OFFSET = 7

function rangeText(range: AnalysisRange | undefined): string | null {
  if (!range) return null
  if ("preset" in range) return rangePreset(range.preset)?.label.toLowerCase() ?? null
  return null
}

function measureLabel(query: MetricQuery): string {
  if (!isCoveredRoute(query.route)) return query.route
  const label = routeCapabilities[query.route].label
  const measure = "measure" in query ? query.measure : undefined
  return measure ? `${label} (${measure.replaceAll("_", " ")})` : label
}

function valueKindOf(query: MetricQuery): ValueKind {
  if (!isCoveredRoute(query.route)) return "count"
  return valueKindFor(query.route, "measure" in query ? query.measure : undefined)
}

/** The point with the largest value of a whole-range answer, with its group's label. */
function largest(result: MetricResult): { value: number; group: string } | null {
  let best: { value: number; group: string } | null = null
  for (const point of result.points) {
    if (best !== null && point.value <= best.value) continue
    const labels = Object.values(point.group).map((value) => groupValueLabel(value))
    best = { value: point.value, group: labels.join(" · ") }
  }
  return best
}

/**
 * A trend's headline is exact or says what it is (ADR-11, and the reductions in
 * `packages/api/src/query/reduction.ts`): an additive measure whose route can total a range shows
 * kansoku's whole-range answer; anything else (unique users, rates, percentiles, rolling windows)
 * shows its latest bucket, dated. Daily values are never summed into a period figure.
 */
export function trendSummary(
  query: MetricQuery,
  range: AnalysisRange | undefined,
  main: MetricResult,
  total?: MetricResult,
): PreviewSummary {
  const label = measureLabel(query)
  const kind = valueKindOf(query)
  if (total) {
    const best = largest(total)
    const grouped = best && best.group ? ` · ${best.group}` : ""
    const period = rangeText(range)
    return {
      headline: formatValue(best?.value ?? null, kind),
      caption: `${label}${grouped}${period ? `, ${period}` : ""}`,
    }
  }
  const [series] = toSeries(main, { topN: null })
  const last = series?.points.findLast((point) => point.value !== null && point.date !== null)
  const grouped =
    series && series.label && Object.keys(series.group).length > 0 ? ` · ${series.label}` : ""
  return {
    headline: formatValue(last?.value ?? null, kind),
    caption: last?.date
      ? `${label}${grouped} on ${cohortLabel(last.date.toISOString(), "day")}`
      : label,
  }
}

/** The last step over the first, of the first funnel (ungrouped, or the first group). */
export function funnelSummary(main: MetricResult): PreviewSummary {
  const [funnel] = toFunnelSteps(main)
  const steps = funnel?.steps.filter((step) => step.reached !== null) ?? []
  const first = steps[0]?.reached ?? null
  const last = steps.at(-1)?.reached ?? null
  const ratio = first && last !== null && steps.length > 1 ? last / first : null
  return {
    headline: formatValue(ratio, "ratio"),
    caption: steps.length > 1 ? `converted over ${steps.length} steps` : "converted",
  }
}

/**
 * Daily: the share retained at the first offset of at least a week. Weekly or monthly: at the
 * first period. Weighted over every cohort, as the Retention tab's summary is.
 */
export function retentionSummary(
  main: MetricResult,
  period: RetentionPeriod = "day",
): PreviewSummary {
  if (period !== "day") {
    const { first } = toRetentionSummary(main, period)
    return first
      ? {
          headline: formatValue(first.ratio, "ratio"),
          caption: `back after ${first.offset} ${first.offset === 1 ? period : `${period}s`}`,
        }
      : { headline: formatValue(null), caption: "retained" }
  }
  const curve = pooledCurve(toRetentionMatrix(main)).filter((point) => point.offset > 0)
  const point =
    curve.find((candidate) => candidate.offset >= RETENTION_HEADLINE_OFFSET) ?? curve[0] ?? null
  if (!point) return { headline: formatValue(null), caption: "retained" }
  return {
    headline: formatValue(point.ratio, "ratio"),
    caption: `back after ${point.offset} ${point.offset === 1 ? "day" : "days"}`,
  }
}

/** What a card runs and shows for one saved analysis, decided without running anything. */
export function previewOf(
  saved: Pick<SavedAnalysis, "name" | "kind" | "documentVersion" | "document">,
  today: CalendarDate,
): PreviewPlan {
  const decoded = decodeAnalysis(saved, today)
  if (!decoded.ok) return decoded
  const range = (saved.document as { range?: AnalysisRange }).range
  let query: MetricQuery
  try {
    // A weekly or monthly retention starts on its period's first day, as the tab sends it.
    query = alignRetentionQuery(queryOfState(decoded.state as never))
  } catch {
    return { ok: false, reason: "the analysis cannot be queried" }
  }
  if (decoded.tabKind === "funnel") {
    return { ok: true, form: "steps", query, summarize: (main) => funnelSummary(main) }
  }
  if (decoded.tabKind === "retention") {
    const period = retentionPeriodOf(query)
    return { ok: true, form: "curve", query, summarize: (main) => retentionSummary(main, period) }
  }
  const total =
    reductionOf(query) === "sum" && acceptsWholeRange(query)
      ? ({ ...query, timeGrain: "none" } as MetricQuery)
      : undefined
  return {
    ok: true,
    form: "spark",
    query,
    ...(total ? { total } : {}),
    summarize: (main, whole) => trendSummary(query, range, main, whole),
  }
}
