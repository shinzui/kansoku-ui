import type { CalendarDate } from "@internationalized/date"

import type { SavedAnalysisLink, Tab } from "@/shell/tabs/registry"

import {
  type AnalysisRange,
  analysisKindOfTab,
  canonicalDocument,
  type EncodeResult,
  encodeAnalysis,
  resolveRange,
} from "./document"

/**
 * Where a tab stands against the library:
 * - `unsaveable`: a kind that is not saved (paths, experiments);
 * - `unsaved`: no link;
 * - `other-connection`: linked to an analysis of another connection's account;
 * - `saved` / `changed`: linked on this connection, and equal to the baseline or not.
 */
export type SaveState = "unsaveable" | "unsaved" | "other-connection" | "saved" | "changed"

function baselineRange(link: SavedAnalysisLink): AnalysisRange | null {
  try {
    const parsed = JSON.parse(link.baseline) as { range?: AnalysisRange }
    return parsed.range ?? null
  } catch {
    return null
  }
}

/**
 * The range a save of this tab keeps under the link's rule: the baseline's preset while the tab's
 * dates are still that preset today, otherwise the tab's own dates.
 */
export function linkedRange(
  state: { from: string; to: string },
  link: SavedAnalysisLink,
  today: CalendarDate,
): AnalysisRange {
  const range = baselineRange(link)
  if (range && "preset" in range) {
    const dates = resolveRange(range, state as Record<string, unknown>, today)
    if (dates && dates.from === state.from && dates.to === state.to) return range
  }
  return { from: state.from, to: state.to }
}

/** The tab encoded as a save under its link would store it. */
export function encodeLinked(tab: Tab, link: SavedAnalysisLink, today: CalendarDate): EncodeResult {
  const state = tab.state as { from: string; to: string }
  return encodeAnalysis({ tabKind: tab.kind, state, range: linkedRange(state, link, today) })
}

/**
 * Documents are compared, not states: the saved document holds a relative range while the tab
 * holds today's dates, so the day after a save still reads as saved, and a range changed by hand
 * still reads as changed.
 */
export function saveStateOf(tab: Tab, activeConnectionId: string, today: CalendarDate): SaveState {
  if (analysisKindOfTab(tab.kind) === null) return "unsaveable"
  const { link } = tab
  if (!link) return "unsaved"
  if (link.connectionId !== activeConnectionId) return "other-connection"
  const encoded = encodeLinked(tab, link, today)
  if (!encoded.ok) return "changed"
  return canonicalDocument(encoded.document) === link.baseline ? "saved" : "changed"
}
