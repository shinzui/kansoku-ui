import { Button } from "@kansoku-ui/ui/components/button"
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@kansoku-ui/ui/components/dropdown-menu"
import { Input } from "@kansoku-ui/ui/components/input"
import { useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { EllipsisVerticalIcon, PlusIcon, XIcon } from "lucide-react"
import { type PointerEvent as ReactPointerEvent, useRef, useState } from "react"

import { links } from "@/lib/links"

import { getTabKind, type Tab, tabKinds } from "./registry"
import {
  closeOthers,
  closeTab,
  duplicateTab,
  moveTab,
  openTab,
  renameTab,
  setSplit,
  useTabs,
} from "./store"

const DRAG_THRESHOLD = 6

function useTabNavigation() {
  const navigate = useNavigate()
  return {
    goTo: (id: string) => void navigate(links.explore(id)),
    goToClosed: (next: string | null) =>
      void navigate(next ? links.explore(next) : { to: "/explore", search: { empty: true } }),
  }
}

export function NewTabMenu({ label = "New tab" }: { label?: string }) {
  const { goTo } = useTabNavigation()
  return (
    <DropdownMenuTrigger>
      <Button size="icon-xs" variant="ghost" aria-label={label}>
        <PlusIcon />
      </Button>
      <DropdownMenu
        className="w-auto"
        aria-label={label}
        onAction={(kind) => goTo(openTab(String(kind)))}
      >
        {tabKinds().map(({ kind, definition }) => {
          const Icon = definition.icon
          return (
            <DropdownMenuItem key={kind} id={kind} textValue={definition.label}>
              <Icon />
              {definition.label}
            </DropdownMenuItem>
          )
        })}
      </DropdownMenu>
    </DropdownMenuTrigger>
  )
}

function TabMenu({ tab, onRename }: { tab: Tab; onRename: () => void }) {
  const { goTo, goToClosed } = useTabNavigation()
  const { activeId, splitId } = useTabs()
  const onAction = (action: unknown) => {
    switch (action) {
      case "duplicate": {
        const copy = duplicateTab(tab.id)
        if (copy) goTo(copy)
        return
      }
      case "rename":
        onRename()
        return
      case "split":
        setSplit(tab.id)
        return
      case "unsplit":
        setSplit(null)
        return
      case "close":
        goToClosed(closeTab(tab.id))
        return
      case "close-others":
        closeOthers(tab.id)
        goTo(tab.id)
        return
      default:
    }
  }
  return (
    <DropdownMenuTrigger>
      <Button size="icon-xs" variant="ghost" className="size-5" aria-label={`${tab.title} menu`}>
        <EllipsisVerticalIcon className="size-3" />
      </Button>
      <DropdownMenu className="w-auto" aria-label={`${tab.title} menu`} onAction={onAction}>
        <DropdownMenuItem id="duplicate">Duplicate</DropdownMenuItem>
        <DropdownMenuItem id="rename">Rename</DropdownMenuItem>
        {tab.id === activeId ? null : tab.id === splitId ? (
          <DropdownMenuItem key="unsplit" id="unsplit">
            Close split
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem key="split" id="split">
            Split with this tab
          </DropdownMenuItem>
        )}
        <DropdownMenuItem id="close">Close</DropdownMenuItem>
        <DropdownMenuItem id="close-others">Close others</DropdownMenuItem>
      </DropdownMenu>
    </DropdownMenuTrigger>
  )
}

function RenameField({ tab, onDone }: { tab: Tab; onDone: () => void }) {
  const [title, setTitle] = useState(tab.title)
  const finished = useRef(false)
  const finish = (save: boolean) => {
    if (finished.current) return
    finished.current = true
    if (save) renameTab(tab.id, title)
    onDone()
  }
  return (
    <Input
      autoFocus
      aria-label="Tab title"
      className="h-6 w-32 px-1 text-xs"
      value={title}
      onChange={(event) => setTitle(event.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        if (event.key === "Enter") finish(true)
        else if (event.key === "Escape") finish(false)
        event.stopPropagation()
      }}
    />
  )
}

function TabButton({
  tab,
  index,
  stripRef,
}: {
  tab: Tab
  index: number
  stripRef: React.RefObject<HTMLDivElement | null>
}) {
  const { activeId, splitId } = useTabs()
  const { goTo, goToClosed } = useTabNavigation()
  const [renaming, setRenaming] = useState(false)
  const dragged = useRef(false)
  const definition = getTabKind(tab.kind)
  const Icon = definition?.icon
  const active = tab.id === activeId

  /** Pointer drag: the tab moves to whichever slot's centre the pointer has passed. */
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || renaming) return
    const startX = event.clientX
    dragged.current = false
    const onMove = (move: PointerEvent) => {
      if (!dragged.current && Math.abs(move.clientX - startX) < DRAG_THRESHOLD) return
      dragged.current = true
      const slots = [...(stripRef.current?.querySelectorAll('[role="tab"]') ?? [])]
      const target = slots.findIndex((slot) => {
        const { left, width } = slot.getBoundingClientRect()
        return move.clientX < left + width / 2
      })
      moveTab(tab.id, target === -1 ? slots.length - 1 : target)
    }
    const onUp = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
  }

  return (
    <div
      role="tab"
      tabIndex={active ? 0 : -1}
      aria-selected={active}
      data-tab-index={index}
      data-split={tab.id === splitId || undefined}
      onPointerDown={onPointerDown}
      onClick={() => {
        if (!dragged.current) goTo(tab.id)
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !renaming) goTo(tab.id)
      }}
      onDoubleClick={() => setRenaming(true)}
      className={cn(
        "group flex h-8 max-w-56 min-w-0 shrink-0 cursor-default items-center gap-1 border-r px-2 text-xs outline-none select-none focus-visible:ring-2 focus-visible:ring-ring",
        active ? "bg-background" : "bg-muted/40 text-muted-foreground hover:bg-muted",
        tab.id === splitId && "border-b-2 border-b-ring",
      )}
    >
      {Icon ? <Icon className="size-3 shrink-0" /> : null}
      {renaming ? (
        <RenameField tab={tab} onDone={() => setRenaming(false)} />
      ) : (
        <span className="truncate">{tab.title}</span>
      )}
      <TabMenu tab={tab} onRename={() => setRenaming(true)} />
      <Button
        size="icon-xs"
        variant="ghost"
        className="size-5"
        aria-label={`Close ${tab.title}`}
        onPress={() => goToClosed(closeTab(tab.id))}
      >
        <XIcon className="size-3" />
      </Button>
    </div>
  )
}

export function TabStrip() {
  const { tabs } = useTabs()
  const stripRef = useRef<HTMLDivElement | null>(null)
  return (
    <div className="flex h-8 shrink-0 items-center border-b bg-muted/20">
      <div
        ref={stripRef}
        role="tablist"
        aria-label="Open analyses"
        className="flex min-w-0 items-center overflow-x-auto"
      >
        {tabs.map((tab, index) => (
          <TabButton key={tab.id} tab={tab} index={index} stripRef={stripRef} />
        ))}
      </div>
      <div className="px-1">
        <NewTabMenu />
      </div>
    </div>
  )
}
