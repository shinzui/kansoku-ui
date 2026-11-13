import type { CalendarDate } from "@internationalized/date"
import {
  ANALYSIS_LIMITS,
  type AnalysisKind,
  isClosedDayRoute,
  type JsonObject,
  type MetricRoute,
  presetIdOf,
  rangePreset,
  rangePresets,
  type RangePresetId,
  type SavedAnalysis,
} from "@kansoku-ui/api"
import { z } from "zod"

import { funnelSearchSchema } from "@/features/analyses/funnel/funnel-state"
import { retentionSearchSchema } from "@/features/analyses/retention/retention-state"
import { metricTabSearchSchema } from "@/features/explore/search"

/**
 * The saved-analysis document: kansoku-ui's own format, which kansoku stores without reading
 * (ADR-14). This module is the only code that knows it. A format change bumps `DOCUMENT_VERSION`
 * and keeps a decoder for every older version.
 *
 * Version 1 is `{ tab, range, state }`: the tab kind the analysis opens as, a relative preset or
 * fixed dates, and the tab's state without `from` and `to`.
 */
export const DOCUMENT_VERSION = 1

/** The tab kinds that can be saved, and the analysis kind each is saved as. */
const KIND_OF_TAB = { metric: "trends", funnel: "funnel", retention: "retention" } as const
export type SaveableTabKind = keyof typeof KIND_OF_TAB

const TAB_OF_KIND: Record<AnalysisKind, SaveableTabKind> = {
  trends: "metric",
  funnel: "funnel",
  retention: "retention",
}

const SCHEMAS: Record<SaveableTabKind, z.ZodType<Record<string, unknown>>> = {
  metric: metricTabSearchSchema as never,
  funnel: funnelSearchSchema as never,
  retention: retentionSearchSchema as never,
}

/** How a saved analysis keeps its dates: relative to the day it is opened, or fixed. */
export type AnalysisRange = { preset: RangePresetId } | { from: string; to: string }

const calendarDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const presetIds = rangePresets.map((preset) => preset.id) as [RangePresetId, ...RangePresetId[]]

const documentV1 = z.object({
  tab: z.enum(["metric", "funnel", "retention"]),
  range: z.union([
    z.object({ preset: z.string() }),
    z.object({ from: calendarDay, to: calendarDay }),
  ]),
  state: z.record(z.string(), z.unknown()),
})
export type AnalysisDocumentV1 = {
  tab: SaveableTabKind
  range: AnalysisRange
  state: JsonObject
}

/** What kansoku stores beside the name: the kind, the format version and the document. */
export interface AnalysisEnvelope {
  kind: AnalysisKind
  documentVersion: number
  document: AnalysisDocumentV1
}

export type EncodeResult = ({ ok: true } & AnalysisEnvelope) | { ok: false; reason: string }

export type DecodeResult =
  | { ok: true; tabKind: SaveableTabKind; state: Record<string, unknown>; title: string }
  | { ok: false; reason: string }

/** `metric` → `trends`, `funnel` → `funnel`, `retention` → `retention`; null if not saveable. */
export function analysisKindOfTab(tabKind: string): AnalysisKind | null {
  return Object.hasOwn(KIND_OF_TAB, tabKind) ? KIND_OF_TAB[tabKind as SaveableTabKind] : null
}

export function tabKindOfAnalysis(kind: AnalysisKind): SaveableTabKind {
  return TAB_OF_KIND[kind]
}

const routeOf = (state: Record<string, unknown>): MetricRoute | null =>
  typeof state.route === "string" ? (state.route as MetricRoute) : null

function closedDayOf(state: Record<string, unknown>): boolean {
  const route = routeOf(state)
  try {
    return route !== null && isClosedDayRoute(route)
  } catch {
    return false
  }
}

function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0]
  if (!issue) return "the state is invalid"
  const path = issue.path.join(".")
  return path ? `${path}: ${issue.message}` : issue.message
}

function withoutDates(state: Record<string, unknown>): Record<string, unknown> {
  const { from: _from, to: _to, ...rest } = state
  return rest
}

export function documentBytes(document: unknown): number {
  return new TextEncoder().encode(JSON.stringify(document)).length
}

/**
 * The envelope for a tab's state. The state is parsed with its kind's schema (which drops
 * anything the kind does not know) before `from` and `to` are replaced by `range`.
 */
export function encodeAnalysis({
  tabKind,
  state,
  range,
}: {
  tabKind: string
  state: unknown
  range: AnalysisRange
}): EncodeResult {
  const kind = analysisKindOfTab(tabKind)
  if (kind === null) return { ok: false, reason: `a ${tabKind} tab cannot be saved` }
  const parsed = SCHEMAS[tabKind as SaveableTabKind].safeParse(state)
  if (!parsed.success) return { ok: false, reason: firstIssue(parsed.error) }
  if ("preset" in range && !rangePreset(range.preset)) {
    return { ok: false, reason: `unknown range preset ${range.preset}` }
  }
  const document: AnalysisDocumentV1 = {
    tab: tabKind as SaveableTabKind,
    range: "preset" in range ? { preset: range.preset } : { from: range.from, to: range.to },
    // Tab states are built from JSON-safe values (they round-trip through the URL and storage).
    state: withoutDates(parsed.data) as JsonObject,
  }
  const bytes = documentBytes(document)
  if (bytes > ANALYSIS_LIMITS.document) {
    return {
      ok: false,
      reason: `the analysis is ${Math.ceil(bytes / 1024)} KiB; a saved analysis holds at most ${ANALYSIS_LIMITS.document / 1024} KiB`,
    }
  }
  return { ok: true, kind, documentVersion: DOCUMENT_VERSION, document }
}

/** The range a document's dates resolve to today, as `YYYY-MM-DD` strings. */
export function resolveRange(
  range: AnalysisRange,
  state: Record<string, unknown>,
  today: CalendarDate,
): { from: string; to: string } | null {
  if (!("preset" in range)) return { from: range.from, to: range.to }
  const preset = rangePreset(range.preset)
  if (!preset) return null
  const { from, to } = preset.range(today, closedDayOf(state))
  return { from: from.toString(), to: to.toString() }
}

/** Reads a saved analysis into a tab kind and full state, dates resolved; it never throws. */
export function decodeAnalysis(
  saved: Pick<SavedAnalysis, "name" | "kind" | "documentVersion" | "document">,
  today: CalendarDate,
): DecodeResult {
  if (saved.documentVersion !== DOCUMENT_VERSION) {
    return {
      ok: false,
      reason: `document version ${saved.documentVersion} is newer than this kansoku-ui reads (${DOCUMENT_VERSION})`,
    }
  }
  const document = documentV1.safeParse(saved.document)
  if (!document.success) return { ok: false, reason: `the document ${firstIssue(document.error)}` }
  const { tab, range, state } = document.data
  if (TAB_OF_KIND[saved.kind] !== tab) {
    return { ok: false, reason: `a ${saved.kind} analysis cannot open as a ${tab} tab` }
  }
  if ("preset" in range && !presetIds.includes(range.preset as RangePresetId)) {
    return { ok: false, reason: `unknown range preset ${range.preset}` }
  }
  const dates = resolveRange(range as AnalysisRange, state, today)
  if (!dates) return { ok: false, reason: "the range cannot be resolved" }
  const parsed = SCHEMAS[tab].safeParse({ ...state, ...dates })
  if (!parsed.success) return { ok: false, reason: firstIssue(parsed.error) }
  return { ok: true, tabKind: tab, state: parsed.data, title: saved.name }
}

/** The range a save offers by default: the preset the tab's dates are today, else its dates. */
export function suggestRange(
  state: { from: string; to: string },
  today: CalendarDate,
): AnalysisRange {
  const preset = presetIdOf(state, today, closedDayOf(state as Record<string, unknown>))
  return preset === null ? { from: state.from, to: state.to } : { preset }
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .toSorted(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, entry]) => [key, sortKeys(entry)]),
  )
}

/** A stable JSON text of a document (sorted keys, no undefined), to tell whether a tab changed. */
export function canonicalDocument(document: unknown): string {
  return JSON.stringify(sortKeys(document))
}
