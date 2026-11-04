import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@kansoku-ui/ui/components/dialog"
import { Kbd, KbdGroup } from "@kansoku-ui/ui/components/kbd"
import { useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useSyncExternalStore } from "react"

import { links } from "@/lib/links"

import { useRightSheet } from "./right-sheet"
import { useRightSidebar } from "./right-sidebar"
import { defaultTabKind } from "./tabs/registry"
import { closeTab, openTab, readTabs } from "./tabs/store"

let shortcutsOpen = false
const listeners = new Set<() => void>()

export function setShortcutsOpen(open: boolean) {
  if (open === shortcutsOpen) return
  shortcutsOpen = open
  for (const listener of listeners) listener()
}

function useShortcutsOpen() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => shortcutsOpen,
    () => false,
  )
}

/** True when the event comes from a place where typing must never trigger shortcuts. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)
}

function anyDialogOpen(): boolean {
  return document.querySelector('[role="dialog"], [role="alertdialog"]') !== null
}

const onExplore = (pathname: string) => pathname === "/explore" || pathname.startsWith("/explore/")

/** Mounted once by the shell. */
export function useGlobalShortcuts(): void {
  const navigate = useNavigate()
  const pathname = useLocation({ select: (location) => location.pathname })
  const { toggle } = useRightSidebar()
  const { current: currentSheet, close: closeSheet } = useRightSheet()

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTypingTarget(event.target)) return

      if (event.key === "Escape") {
        if (currentSheet && !anyDialogOpen()) closeSheet()
        return
      }
      if (anyDialogOpen()) return

      if (event.altKey && !event.metaKey && !event.ctrlKey) {
        // Option-digit composes a character on macOS, so read the physical key.
        const digit = /^Digit([1-9])$/.exec(event.code)?.[1]
        if (digit && onExplore(pathname)) {
          const tab = readTabs().tabs[Number(digit) - 1]
          if (tab) {
            event.preventDefault()
            void navigate(links.explore(tab.id))
          }
        } else if (event.code === "KeyT") {
          event.preventDefault()
          void navigate(links.explore(openTab(defaultTabKind())))
        } else if (event.code === "KeyW" && onExplore(pathname)) {
          const { activeId } = readTabs()
          if (activeId) {
            event.preventDefault()
            const next = closeTab(activeId)
            void navigate(next ? links.explore(next) : { to: "/explore", search: { empty: true } })
          }
        }
        return
      }
      if (event.metaKey || event.ctrlKey) return
      if (event.key === "]") {
        event.preventDefault()
        toggle()
      } else if (event.key === "?") {
        event.preventDefault()
        setShortcutsOpen(true)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [navigate, pathname, toggle, currentSheet, closeSheet])
}

function Binding({ keys, description }: { keys: string[]; description: string }) {
  return (
    <div className="contents">
      <dt>
        <KbdGroup>
          {keys.map((key) => (
            <Kbd key={key}>{key}</Kbd>
          ))}
        </KbdGroup>
      </dt>
      <dd className="text-muted-foreground">{description}</dd>
    </div>
  )
}

export function ShortcutsDialog() {
  const open = useShortcutsOpen()
  return (
    <Dialog isOpen={open} onOpenChange={setShortcutsOpen}>
      <DialogHeader>
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription>Shortcuts never fire while you type in a field.</DialogDescription>
      </DialogHeader>
      <dl className="grid grid-cols-[max-content_1fr] items-center gap-x-4 gap-y-2 text-sm">
        <Binding keys={["]"]} description="Toggle the options panel" />
        <Binding keys={["Esc"]} description="Close the inspector sheet" />
        <Binding keys={["Alt", "1…9"]} description="Switch to a tab" />
        <Binding keys={["Alt", "T"]} description="Open a new tab" />
        <Binding keys={["Alt", "W"]} description="Close the active tab" />
        <Binding keys={["?"]} description="Show this help" />
      </dl>
    </Dialog>
  )
}
