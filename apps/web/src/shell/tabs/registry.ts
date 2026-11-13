import type { LucideIcon } from "lucide-react"
import type { ComponentType } from "react"
import type { z } from "zod"

/**
 * A tab opened from, or saved to, a saved analysis on one connection (ADR-14). The shell only
 * stores it; the insights feature decides what it means.
 */
export interface SavedAnalysisLink {
  type: "saved-analysis"
  connectionId: string
  analysisId: string
  /** The revision last read or written; a save of changes sends it. */
  revision: string
  name: string
  /** `canonicalDocument` of the analysis as last opened or saved: the baseline for "changed". */
  baseline: string
}

export type TabLink = SavedAnalysisLink

export interface Tab<State = unknown> {
  id: string
  kind: string
  title: string
  state: State
  createdAt: string
  /** Absent for an ordinary tab; copies of a tab never carry one. */
  link?: TabLink
}

export interface TabKindProps<State> {
  tab: Tab<State>
  update: (state: State) => void
}

export interface TabKindDefinition<State = unknown> {
  label: string
  icon: LucideIcon
  /** The kind's state as it appears in search parameters, beside `tabKind`. */
  searchSchema: z.ZodType<State>
  component: ComponentType<TabKindProps<State>>
  createDefault: () => State
}

const kinds = new Map<string, TabKindDefinition>()

/** Registers an analysis kind, at module scope in a feature's `register.ts`. */
export function registerTabKind<State>(kind: string, definition: TabKindDefinition<State>): void {
  kinds.set(kind, definition as unknown as TabKindDefinition)
}

export function getTabKind(kind: string): TabKindDefinition | undefined {
  return kinds.get(kind)
}

export function tabKinds(): { kind: string; definition: TabKindDefinition }[] {
  return [...kinds].map(([kind, definition]) => ({ kind, definition }))
}

/** What `Alt+T` opens: the first real analysis once one is registered. */
export function defaultTabKind(): string {
  const real = tabKinds().find(({ kind }) => kind !== "placeholder")
  return real?.kind ?? "placeholder"
}
