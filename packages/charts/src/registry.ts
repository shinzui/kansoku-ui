import type { MetricQuery, MetricResult, TimeGrain } from "@kansoku-ui/api"
import type { ComponentType } from "react"

import { analysisKinds } from "./definitions/analysis"
import { categoricalKinds } from "./definitions/categorical"
import { multiMeasureKinds } from "./definitions/panels"
import { partToWholeKinds } from "./definitions/part-to-whole"
import type { DrawContext } from "./definitions/shared"
import { temporalKinds } from "./definitions/temporal"
import { timePatternKinds } from "./definitions/time-patterns"
import { valueKinds } from "./definitions/values"
import type { ValueKind } from "./format"
import type { ChartKind } from "./kinds"
import type { ChartOptions } from "./options"
import { retentionCohortsKind } from "./retention-cohorts"
import type { ResultShape } from "./shape"

export type { DrawContext } from "./definitions/shared"

export type ChartFamily =
  | "trend"
  | "compare"
  | "share"
  | "pattern"
  | "change"
  | "behaviour"
  | "values"

/** The order families appear in the kind picker. */
export const FAMILY_ORDER: readonly ChartFamily[] = [
  "trend",
  "compare",
  "share",
  "pattern",
  "change",
  "behaviour",
  "values",
]

export interface KindContext {
  result: MetricResult
  query?: MetricQuery | undefined
  /** The previous period's answer, when the screen has loaded one. */
  comparison?: MetricResult | undefined
  /** Whether the screen can load a previous period at all. */
  canCompare: boolean
}

export interface KindComponentProps {
  result: MetricResult
  options: ChartOptions
  grain: TimeGrain | undefined
  valueKind: ValueKind
}

export interface ChartKindDefinition {
  id: ChartKind
  label: string
  family: ChartFamily
  /** Position among a shape's kinds; the lowest is that shape's default. Absent: not offered. */
  order: Partial<Record<ResultShape, number>>
  /** A further condition on the answer: a grain, a series count. */
  when?: (context: KindContext) => boolean
  /** What the screen must load before this kind can draw. */
  requires?: (context: KindContext) => { comparison?: boolean }
  /** A chart kind returns a TanStack Charts definition; an HTML kind names a component. */
  draw?: (context: DrawContext) => unknown
  component?: ComponentType<KindComponentProps>
  height?: (result: MetricResult, minimum: number) => number
  /** A stack cannot hold a gap: this kind forces zeros, and nothing else invents them. */
  fillMissing?: "zero"
  /** A draggable range on x: over a time scale, or over a band scale of buckets. */
  brush?: "time" | "band"
  /** Draws `options.comparison` as a dashed overlay, which the chart's caption then explains. */
  dashedComparison?: boolean
  /** How many series this kind keeps before folding, unless the analyst has said. */
  defaultTopN?: number
  /** Takes moving averages, running totals, reference lines, bands, and notes. */
  overlays?: boolean
  /** Accepts small multiples. */
  facet?: boolean
  /** False when a drawn mark has no point of an answer behind it to inspect. */
  select?: boolean
  /** A warning shown above the chart. */
  notice?: (context: DrawContext) => string | null
  /** What a screen reader hears beyond the label, unless the screen says otherwise. */
  description?: string
}

/** Every kind. A new family is one file under `definitions/` and one spread line here. */
export const KIND_DEFINITIONS: ChartKindDefinition[] = [
  ...temporalKinds,
  ...categoricalKinds,
  retentionCohortsKind,
  ...analysisKinds,
  ...multiMeasureKinds,
  ...partToWholeKinds,
  ...timePatternKinds,
  ...valueKinds,
]

export function chartKind(id: ChartKind): ChartKindDefinition {
  const definition = KIND_DEFINITIONS.find((candidate) => candidate.id === id)
  if (!definition) throw new Error(`Unregistered chart kind: ${id}`)
  return definition
}

export function kindLabel(id: ChartKind): string {
  return chartKind(id).label
}

export function kindFamily(id: ChartKind): ChartFamily {
  return chartKind(id).family
}

/** What a kind needs loaded for this answer; nothing, for most kinds. */
export function kindRequirements(id: ChartKind, context: KindContext): { comparison?: boolean } {
  return chartKind(id).requires?.(context) ?? {}
}
