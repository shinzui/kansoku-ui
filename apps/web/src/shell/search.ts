import { z } from "zod"

import { getTabKind } from "./tabs/registry"

/** Search parameters every page under the shell layout accepts. */
export const shellSearchSchema = z.object({ sheet: z.string().optional() })
export type ShellSearch = z.infer<typeof shellSearchSchema>

/**
 * The search key naming a tab's kind in `/explore/$tabId`. A kind's own state is flat beside it,
 * and a metric tab's state has a `kind` of its own (the chart kind).
 */
export const TAB_KIND_KEY = "tabKind"

export interface TabSearch {
  kind: string
  state: Record<string, unknown>
}

/** A tab's search parameters: `{tabKind, ...state}`, with undefined keys dropped. */
export function tabSearchFrom(kind: string, state: unknown): Record<string, unknown> {
  const flat = Object.entries(state as Record<string, unknown>).filter(
    ([, value]) => value !== undefined,
  )
  return { [TAB_KIND_KEY]: kind, ...Object.fromEntries(flat) }
}

/**
 * Reads a shared URL's search parameters. Kinds register at module scope, so a later plan's kinds
 * join automatically; an unknown kind or a state its schema rejects is simply not a tab.
 */
export function parseTabSearch(search: Record<string, unknown>): TabSearch | null {
  const { [TAB_KIND_KEY]: kind, sheet: _sheet, ...state } = search
  if (typeof kind !== "string") return null
  const definition = getTabKind(kind)
  if (!definition) return null
  const parsed = definition.searchSchema.safeParse(state)
  return parsed.success ? { kind, state: parsed.data as Record<string, unknown> } : null
}

/** Equal regardless of key order, so the URL mirror does not navigate needlessly. */
export function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_, entry: unknown) =>
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? Object.fromEntries(
          Object.entries(entry).toSorted(([left], [right]) => left.localeCompare(right)),
        )
      : entry,
  )
}
