import { Button } from "@kansoku-ui/ui/components/button"
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@kansoku-ui/ui/components/resizable"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useNavigate } from "@tanstack/react-router"
import { createElement, useEffect, useState } from "react"

import { links } from "@/lib/links"

import { SidebarScopeContext } from "../right-sidebar"
import { parseTabSearch, stableStringify, tabSearchFrom } from "../search"
import { defaultTabKind, getTabKind, type Tab } from "./registry"
import { adoptTab, openTab, setActive, updateState, useTabs, wasClosed } from "./store"
import { NewTabMenu, TabStrip } from "./tab-strip"

export function WorkspaceSkeleton() {
  return (
    <div data-testid="tabs-skeleton" className="flex h-8 items-center gap-2 border-b px-2">
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-4 w-24" />
    </div>
  )
}

function TabPane({ tab, focused }: { tab: Tab; focused: boolean }) {
  const definition = getTabKind(tab.kind)
  if (!definition) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        This tab&apos;s kind, {tab.kind}, is no longer available.
      </p>
    )
  }
  return (
    <SidebarScopeContext.Provider value={focused}>
      {createElement(definition.component, {
        tab,
        update: (state: unknown) => updateState(tab.id, state),
      })}
    </SidebarScopeContext.Provider>
  )
}

/** The active tab's state is the source of truth; the search parameters mirror it. */
function useSearchMirror(tab: Tab | undefined, search: Record<string, unknown>) {
  const navigate = useNavigate()
  const mirror = tab ? tabSearchFrom(tab.kind, tab.state) : null
  const wanted = mirror ? stableStringify(mirror) : null
  const { sheet: _sheet, ...current } = search
  const currentText = stableStringify(current)
  useEffect(() => {
    if (!tab || wanted === null || wanted === currentText) return
    void navigate({
      ...links.explore(tab.id),
      // The sheet may have just closed: its current value is the router's, not this render's.
      search: ((previous: { sheet?: string }) => ({ ...mirror, sheet: previous.sheet })) as never,
      replace: true,
    })
    // `mirror` is derived from `wanted`.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [tab?.id, wanted, currentText, navigate])
}

/** Stays on the same pane while another is focused; a click inside a pane focuses it. */
function SplitPanes({ active, split }: { active: Tab; split: Tab }) {
  const [focusedId, setFocusedId] = useState(active.id)
  const focused = focusedId === split.id ? split.id : active.id
  return (
    <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
      {[active, split].flatMap((tab, index) => {
        const panel = (
          <ResizablePanel key={tab.id} minSize="20%" defaultSize="50%">
            <section
              aria-label={tab.title}
              data-testid="tab-pane"
              data-focused={tab.id === focused}
              className="flex h-full flex-col"
              onPointerDownCapture={() => setFocusedId(tab.id)}
              onFocusCapture={() => setFocusedId(tab.id)}
            >
              <header className="flex h-6 shrink-0 items-center border-b px-2 text-xs text-muted-foreground">
                {tab.title}
              </header>
              <div className="min-h-0 flex-1 overflow-auto">
                <TabPane tab={tab} focused={tab.id === focused} />
              </div>
            </section>
          </ResizablePanel>
        )
        return index === 0 ? [panel] : [<ResizableHandle key="handle" withHandle />, panel]
      })}
    </ResizablePanelGroup>
  )
}

/** `/explore/$tabId`: a known tab, a shared URL to adopt, or an explanation. */
export function TabWorkspace({
  tabId,
  search,
}: {
  tabId: string
  search: Record<string, unknown>
}) {
  const { tabs, activeId, splitId, hydrated } = useTabs()
  const navigate = useNavigate()
  const tab = tabs.find((candidate) => candidate.id === tabId)
  const shared = !tab && hydrated && !wasClosed(tabId) ? parseTabSearch(search) : null
  const sharedText = shared ? stableStringify(shared) : null

  useEffect(() => {
    if (tab) setActive(tab.id)
  }, [tab])

  useEffect(() => {
    if (!tab && hydrated && shared) adoptTab(tabId, shared.kind, shared.state)
    // `shared` is derived from `sharedText`.
    // oxlint-disable-next-line react/exhaustive-deps
  }, [tab, hydrated, tabId, sharedText])

  useSearchMirror(tab && tab.id === activeId ? tab : undefined, search)

  if (!hydrated) return <WorkspaceSkeleton />
  if (!tab && shared) return <WorkspaceSkeleton />

  const split =
    splitId && splitId !== tabId ? tabs.find((other) => other.id === splitId) : undefined
  return (
    <div className="flex h-full min-h-0 flex-col">
      <TabStrip />
      {tab ? (
        split ? (
          <SplitPanes active={tab} split={split} />
        ) : (
          <div className="min-h-0 flex-1 overflow-auto" data-testid="tab-pane">
            <TabPane tab={tab} focused />
          </div>
        )
      ) : (
        <div className="flex flex-col items-start gap-2 p-4">
          <p className="text-sm">This tab no longer exists.</p>
          <Button
            variant="outline"
            onPress={() => void navigate(links.explore(openTab(defaultTabKind())))}
          >
            Open a new tab
          </Button>
        </div>
      )}
    </div>
  )
}

/** `/explore`: the active tab, a fresh one, or (after closing the last) a prompt. */
export function ExploreIndex({ empty }: { empty: boolean }) {
  const { tabs, activeId, hydrated } = useTabs()
  const navigate = useNavigate()

  useEffect(() => {
    if (!hydrated || (empty && tabs.length === 0)) return
    const target = activeId ?? tabs[0]?.id ?? openTab(defaultTabKind())
    void navigate({ ...links.explore(target), replace: true })
  }, [hydrated, empty, tabs, activeId, navigate])

  if (!(hydrated && empty && tabs.length === 0)) return <WorkspaceSkeleton />
  return (
    <div className="flex flex-col items-start gap-2 p-4" data-testid="empty-workspace">
      <p className="text-sm">No analyses are open.</p>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        Open one <NewTabMenu />
      </div>
    </div>
  )
}
