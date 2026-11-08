import { type MetricQuery, type MetricRoute, type Reduction, reductionOf } from "@kansoku-ui/api"
import { COHORT_PART_KEY, METRIC_PART_KEY, type ValueKind } from "@kansoku-ui/charts"
import type { ComponentType } from "react"
import { z } from "zod"

/** Each part is its own bounded answer (kansoku ADR-9), so a chart asks for few of them. */
export const MAX_PARTS = 8
export const MAX_COHORTS = 6

/** A route and its own options; the range, grain, grouping, and filters come from the tab. */
export const metricVariantSchema = z.object({
  route: z.string(),
  measure: z.string().optional(),
  window: z.string().optional(),
  aggregate: z.string().optional(),
  attribution: z.string().optional(),
  includeBots: z.boolean().optional(),
  containsEvent: z.array(z.string()).optional(),
  metric: z.string().optional(),
  events: z.array(z.string()).optional(),
  aggregation: z.string().optional(),
  property: z.string().optional(),
  quantile: z.number().optional(),
  denominatorEvents: z.array(z.string()).optional(),
  denominatorAggregation: z.string().optional(),
})
export type MetricVariant = z.infer<typeof metricVariantSchema> & { route: MetricRoute }

/** One slot, so the two modes are exclusive. A copied URL keeps this shape forever. */
export const composeSchema = z.discriminatedUnion("by", [
  z.object({
    by: z.literal("cohorts"),
    ids: z.array(z.uuid()).min(1).max(MAX_COHORTS),
    everyone: z.boolean().optional(),
  }),
  z.object({
    by: z.literal("metrics"),
    metrics: z.array(metricVariantSchema).min(1).max(2),
  }),
])
export type Compose = z.infer<typeof composeSchema>
export type CompositionBy = Compose["by"]

/** One answer a composed chart needs, with what a kind must know about it. */
export interface PartQuery {
  id: string
  label: string
  query: MetricQuery
  valueKind: ValueKind
  reduction: Reduction
  /** The reserved group key its answer is tagged with; absent for a plain answer. */
  partKey?: string
}

/** The tab state a composition reads; this file cannot import `search.ts`, which imports it. */
export interface ComposableState {
  compose?: Compose | undefined
}

export interface CompositionDefinition<State extends ComposableState = ComposableState> {
  label: string
  /** The parts of a chart, in legend order. */
  resolve: (args: {
    compose: Compose
    query: MetricQuery
    labels: Readonly<Record<string, string>>
    baseValueKind: ValueKind
  }) => Omit<PartQuery, "partKey">[]
  /** The editor shown in the query panel's "Compare" section. */
  Control: ComponentType<{
    state: State
    query: MetricQuery
    onChange: (state: State) => void
  }>
  /**
   * Names ids, such as a cohort's name for its UUID; null while the names are loading, so a chart
   * waits rather than calling a known cohort unknown. Called on every render, in order.
   */
  useLabels?: (compose: Compose | undefined) => Readonly<Record<string, string>> | null
}

const PART_KEYS: Record<CompositionBy, string> = {
  cohorts: COHORT_PART_KEY,
  metrics: METRIC_PART_KEY,
}

const REGISTERED = new Map<CompositionBy, CompositionDefinition<never>>()

/** Called at module scope from a feature's `register.ts`, as tab kinds are. */
export function registerComposition<State extends ComposableState>(
  by: CompositionBy,
  definition: CompositionDefinition<State>,
): void {
  REGISTERED.set(by, definition as unknown as CompositionDefinition<never>)
}

export function registeredCompositions(): {
  by: CompositionBy
  definition: CompositionDefinition<never>
}[] {
  return [...REGISTERED].map(([by, definition]) => ({ by, definition }))
}

/** The composition in effect: a value nobody registered stays in the URL and is ignored. */
export function activeComposition(state: ComposableState): CompositionBy | null {
  const by = state.compose?.by
  return by !== undefined && REGISTERED.has(by) ? by : null
}

/** What `useCompositionLabels` answers while any name is still loading. */
export const PENDING_LABELS: Readonly<Record<string, string>> = Object.freeze({})

/** Every registered hook, in registration order, so the hook order never changes. */
export function useCompositionLabels(
  compose: Compose | undefined,
): Readonly<Record<string, string>> {
  const labels: Record<string, string> = {}
  let pending = false
  for (const definition of REGISTERED.values()) {
    const useLabels = definition.useLabels
    if (!useLabels) continue
    // oxlint-disable-next-line react/rules-of-hooks -- registered once at module scope.
    const named = useLabels(compose)
    if (named === null) pending = true
    else Object.assign(labels, named)
  }
  return pending ? PENDING_LABELS : labels
}

/** The answers a tab's chart needs: its own query alone, unless a composition is in effect. */
export function partQueriesOf(
  state: ComposableState,
  query: MetricQuery,
  labels: Readonly<Record<string, string>>,
  baseValueKind: ValueKind = "count",
): PartQuery[] {
  const by = activeComposition(state)
  const definition = by ? REGISTERED.get(by) : undefined
  if (!by || !definition || !state.compose) {
    return [
      { id: "base", label: "", query, valueKind: baseValueKind, reduction: reductionOf(query) },
    ]
  }
  return definition
    .resolve({ compose: state.compose, query, labels, baseValueKind })
    .slice(0, MAX_PARTS)
    .map((part) => ({ ...part, partKey: PART_KEYS[by] }))
}

/** For tests: a composition registered by one test must not leak into the next. */
export function unregisterComposition(by: CompositionBy): void {
  REGISTERED.delete(by)
}
