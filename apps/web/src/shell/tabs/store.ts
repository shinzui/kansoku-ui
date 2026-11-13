import { useSyncExternalStore } from "react"

import { getTabKind, type Tab, type TabLink } from "./registry"

export const TABS_STORAGE_KEY = "kansoku-ui.tabs.v1"

export interface TabsSnapshot {
  tabs: Tab[]
  activeId: string | null
  splitId: string | null
  hydrated: boolean
}

const EMPTY: TabsSnapshot = { tabs: [], activeId: null, splitId: null, hydrated: false }

let snapshot = EMPTY
const listeners = new Set<() => void>()

/**
 * Closed in this session. Closing a tab leaves its URL in place until the navigation lands, and
 * that URL's search parameters would otherwise read as a shared link and bring the tab back.
 */
const closedIds = new Set<string>()

export function wasClosed(id: string): boolean {
  return closedIds.has(id)
}

function persist(next: TabsSnapshot) {
  try {
    window.localStorage.setItem(
      TABS_STORAGE_KEY,
      JSON.stringify({ tabs: next.tabs, activeId: next.activeId, splitId: next.splitId }),
    )
  } catch {
    // Storage may be unavailable or full; the in-memory workspace still works.
  }
}

function commit(next: TabsSnapshot) {
  snapshot = next
  persist(next)
  for (const listener of listeners) listener()
}

function isTab(value: unknown): value is Tab {
  const tab = value as Partial<Tab> | null
  return (
    typeof tab?.id === "string" &&
    typeof tab.kind === "string" &&
    typeof tab.title === "string" &&
    typeof tab.state === "object" &&
    tab.state !== null
  )
}

function isLink(value: unknown): value is TabLink {
  const link = value as Partial<TabLink> | null
  return (
    link?.type === "saved-analysis" &&
    typeof link.connectionId === "string" &&
    typeof link.analysisId === "string" &&
    typeof link.revision === "string" &&
    typeof link.name === "string" &&
    typeof link.baseline === "string"
  )
}

/** A stored tab with a malformed link keeps its analysis and loses the link. */
function withValidLink(tab: Tab): Tab {
  if (tab.link === undefined || isLink(tab.link)) return tab
  const { link: _link, ...rest } = tab
  return rest
}

/** Anything malformed is absent: the store never throws on what the browser kept. */
function readStorage(): Pick<TabsSnapshot, "tabs" | "activeId" | "splitId"> {
  try {
    const raw = window.localStorage.getItem(TABS_STORAGE_KEY)
    if (raw) {
      const stored = JSON.parse(raw) as { tabs?: unknown; activeId?: unknown; splitId?: unknown }
      const tabs = Array.isArray(stored.tabs) ? stored.tabs.filter(isTab).map(withValidLink) : []
      const known = (id: unknown) =>
        typeof id === "string" && tabs.some((tab) => tab.id === id) ? id : null
      return { tabs, activeId: known(stored.activeId), splitId: known(stored.splitId) }
    }
  } catch {
    // Fall through to the empty workspace.
  }
  return { tabs: [], activeId: null, splitId: null }
}

/** Called after mount: the server and the first client render both see the empty store. */
export function hydrateTabs(): void {
  if (snapshot.hydrated) return
  snapshot = { ...readStorage(), hydrated: true }
  for (const listener of listeners) listener()
}

/** For tests: forget everything held in memory. */
export function resetTabsForTests(): void {
  snapshot = EMPTY
  closedIds.clear()
}

export function readTabs(): TabsSnapshot {
  return snapshot
}

export function useTabs(): TabsSnapshot {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => snapshot,
    () => EMPTY,
  )
}

function defaultTitle(kind: string): string {
  return getTabKind(kind)?.label ?? kind
}

function appended(tab: Tab): TabsSnapshot {
  return { ...snapshot, tabs: [...snapshot.tabs, tab], activeId: tab.id }
}

/** Creates a tab of a registered kind and activates it; returns its id. */
export function openTab(kind: string, state?: unknown, title?: string): string {
  const id = crypto.randomUUID()
  adoptTab(id, kind, state, title)
  return id
}

/** Creates a tab with a known id: this is how a shared URL opens. */
export function adoptTab(id: string, kind: string, state?: unknown, title?: string): void {
  commit(
    appended({
      id,
      kind,
      title: title ?? defaultTitle(kind),
      state: state ?? getTabKind(kind)?.createDefault() ?? {},
      createdAt: new Date().toISOString(),
    }),
  )
}

/** Closes a tab, activating its neighbour; returns the id now active. */
export function closeTab(id: string): string | null {
  const index = snapshot.tabs.findIndex((tab) => tab.id === id)
  if (index === -1) return snapshot.activeId
  closedIds.add(id)
  const tabs = snapshot.tabs.filter((tab) => tab.id !== id)
  const neighbour = tabs[index] ?? tabs[index - 1] ?? null
  const activeId = snapshot.activeId === id ? (neighbour?.id ?? null) : snapshot.activeId
  const splitId = snapshot.splitId === id || snapshot.splitId === activeId ? null : snapshot.splitId
  commit({ ...snapshot, tabs, activeId, splitId })
  return activeId
}

export function closeOthers(id: string): void {
  for (const tab of snapshot.tabs) {
    if (tab.id !== id) closedIds.add(tab.id)
  }
  const tabs = snapshot.tabs.filter((tab) => tab.id === id)
  commit({ ...snapshot, tabs, activeId: tabs[0]?.id ?? null, splitId: null })
}

export function renameTab(id: string, title: string): void {
  const trimmed = title.trim()
  if (trimmed.length === 0) return
  commit({
    ...snapshot,
    tabs: snapshot.tabs.map((tab) => (tab.id === id ? { ...tab, title: trimmed } : tab)),
  })
}

export function moveTab(id: string, toIndex: number): void {
  const from = snapshot.tabs.findIndex((tab) => tab.id === id)
  const moving = snapshot.tabs[from]
  if (!moving || from === toIndex) return
  const tabs = snapshot.tabs.filter((tab) => tab.id !== id)
  tabs.splice(Math.max(0, Math.min(toIndex, tabs.length)), 0, moving)
  commit({ ...snapshot, tabs })
}

/** Copies a tab after itself and activates the copy; returns its id. */
export function duplicateTab(id: string): string | null {
  const index = snapshot.tabs.findIndex((tab) => tab.id === id)
  const original = snapshot.tabs[index]
  if (!original) return null
  const { link: _link, ...unlinked } = original
  const copy: Tab = {
    ...unlinked,
    id: crypto.randomUUID(),
    title: `${original.title} copy`,
    state: structuredClone(original.state),
    createdAt: new Date().toISOString(),
  }
  const tabs = [...snapshot.tabs]
  tabs.splice(index + 1, 0, copy)
  commit({ ...snapshot, tabs, activeId: copy.id })
  return copy.id
}

export function setActive(id: string): void {
  if (snapshot.activeId === id) return
  const splitId = snapshot.splitId === id ? snapshot.activeId : snapshot.splitId
  commit({ ...snapshot, activeId: id, splitId })
}

export function setSplit(id: string | null): void {
  if (id === snapshot.activeId) return
  commit({ ...snapshot, splitId: id })
}

export function updateState(id: string, state: unknown): void {
  commit({
    ...snapshot,
    tabs: snapshot.tabs.map((tab) => (tab.id === id ? { ...tab, state } : tab)),
  })
}

/** Links a tab to a saved analysis, replacing any earlier link. */
export function linkTab(id: string, link: TabLink): void {
  commit({
    ...snapshot,
    tabs: snapshot.tabs.map((tab) => (tab.id === id ? { ...tab, link } : tab)),
  })
}

/** Makes a tab an ordinary unsaved tab again, keeping its state. */
export function unlinkTab(id: string | null | undefined): void {
  if (!id || !snapshot.tabs.some((tab) => tab.id === id && tab.link)) return
  commit({
    ...snapshot,
    tabs: snapshot.tabs.map((tab) => {
      if (tab.id !== id) return tab
      const { link: _link, ...rest } = tab
      return rest
    }),
  })
}

/** The open tab linked to this analysis on this connection, if any. */
export function findLinkedTab(connectionId: string, analysisId: string): string | null {
  const tab = snapshot.tabs.find(
    (candidate) =>
      candidate.link?.connectionId === connectionId && candidate.link.analysisId === analysisId,
  )
  return tab?.id ?? null
}
