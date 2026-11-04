import type { LucideIcon } from "lucide-react"
import type { ComponentType } from "react"
import type { z } from "zod"

export interface Tab<State = unknown> {
  id: string
  kind: string
  title: string
  state: State
  createdAt: string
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
