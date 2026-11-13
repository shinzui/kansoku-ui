import type { CalendarDate } from "@internationalized/date"
import type { SavedAnalysis } from "@kansoku-ui/api"

import type { SavedAnalysisLink } from "@/shell/tabs/registry"
import { findLinkedTab, linkTab, openTab, setActive } from "@/shell/tabs/store"

import { type AnalysisRange, canonicalDocument, decodeAnalysis, encodeAnalysis } from "./document"

export type OpenResult = { ok: true; tabId: string } | { ok: false; reason: string }

/**
 * The baseline a linked tab compares itself with: the document re-encoded from the decoded state,
 * so a document written by another client (or an older encoder) that differs only in what the
 * codec normalizes does not read as changed the moment it opens.
 */
export function baselineOf(
  saved: Pick<SavedAnalysis, "document">,
  tabKind: string,
  state: unknown,
): string {
  const range = (saved.document as { range?: AnalysisRange }).range
  if (range) {
    const encoded = encodeAnalysis({ tabKind, state, range })
    if (encoded.ok) return canonicalDocument(encoded.document)
  }
  return canonicalDocument(saved.document)
}

export function linkOf(
  saved: SavedAnalysis,
  connectionId: string,
  baseline: string,
): SavedAnalysisLink {
  return {
    type: "saved-analysis",
    connectionId,
    analysisId: saved.id,
    revision: saved.revision,
    name: saved.name,
    baseline,
  }
}

/**
 * Opens a saved analysis as an ordinary Explorer tab linked to it (ADR-14). A tab already linked
 * to it on this connection is focused instead, keeping whatever edits it holds. Call it only once
 * the tab store has hydrated, or the stored workspace would replace the new tab.
 */
export function openSavedAnalysis(
  saved: SavedAnalysis,
  connectionId: string,
  today: CalendarDate,
): OpenResult {
  const existing = findLinkedTab(connectionId, saved.id)
  if (existing) {
    setActive(existing)
    return { ok: true, tabId: existing }
  }
  const decoded = decodeAnalysis(saved, today)
  if (!decoded.ok) return decoded
  const tabId = openTab(decoded.tabKind, decoded.state, decoded.title)
  linkTab(tabId, linkOf(saved, connectionId, baselineOf(saved, decoded.tabKind, decoded.state)))
  return { ok: true, tabId }
}
