import { Button } from "@kansoku-ui/ui/components/button"
import { useHydrated } from "@tanstack/react-router"
import { PanelRightCloseIcon, PanelRightOpenIcon } from "lucide-react"
import {
  createContext,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"

import {
  clampSidebarWidth,
  RIGHT_SIDEBAR_MAX_WIDTH,
  RIGHT_SIDEBAR_MIN_WIDTH,
  writeRightSidebarCookie,
} from "./layout-cookies"

export interface RightSidebarState {
  open: boolean
  setOpen: (open: boolean) => void
  toggle: () => void
  width: number
  setWidth: (width: number) => void
}

interface InternalState extends RightSidebarState {
  target: HTMLElement | null
  setTarget: (element: HTMLElement | null) => void
  contentCount: number
  register: () => () => void
}

const RightSidebarContext = createContext<InternalState | null>(null)

/**
 * In a split workspace, only the focused pane's panel appears in the sidebar. A pane sets this to
 * false around its kind's component; everything else renders unconditionally.
 */
export const SidebarScopeContext = createContext(true)

export function RightSidebarProvider({
  initialOpen,
  initialWidth,
  children,
}: {
  initialOpen: boolean
  initialWidth: number
  children: ReactNode
}) {
  const [open, setOpenState] = useState(initialOpen)
  const [width, setWidthState] = useState(initialWidth)
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const [contentCount, setContentCount] = useState(0)
  const widthRef = useRef(width)
  const openRef = useRef(open)

  const setOpen = useCallback((next: boolean) => {
    openRef.current = next
    setOpenState(next)
    writeRightSidebarCookie(next, widthRef.current)
  }, [])
  const toggle = useCallback(() => setOpen(!openRef.current), [setOpen])
  const setWidth = useCallback((next: number) => {
    const clamped = clampSidebarWidth(next)
    widthRef.current = clamped
    setWidthState(clamped)
    writeRightSidebarCookie(openRef.current, clamped)
  }, [])
  const register = useCallback(() => {
    setContentCount((count) => count + 1)
    return () => setContentCount((count) => count - 1)
  }, [])

  const value = useMemo(
    () => ({ open, setOpen, toggle, width, setWidth, target, setTarget, contentCount, register }),
    [open, setOpen, toggle, width, setWidth, target, contentCount, register],
  )
  return <RightSidebarContext.Provider value={value}>{children}</RightSidebarContext.Provider>
}

function useInternal(): InternalState {
  const value = useContext(RightSidebarContext)
  if (!value) throw new Error("the right sidebar is only available inside the shell")
  return value
}

export function useRightSidebar(): RightSidebarState {
  const { open, setOpen, toggle, width, setWidth } = useInternal()
  return { open, setOpen, toggle, width, setWidth }
}

/** A page's configuration panel: its children render in the sidebar through a portal. */
export function RightSidebarContent({ children }: { children: ReactNode }) {
  const { target, register } = useInternal()
  const inScope = useContext(SidebarScopeContext)
  useEffect(() => (inScope ? register() : undefined), [inScope, register])
  return target && inScope ? createPortal(children, target) : null
}

function ResizeHandle() {
  const { width, setWidth } = useInternal()
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = width
    const onMove = (move: PointerEvent) => setWidth(startWidth + startX - move.clientX)
    const onUp = () => {
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerup", onUp)
    }
    window.addEventListener("pointermove", onMove)
    window.addEventListener("pointerup", onUp)
  }
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") setWidth(width + 24)
    else if (event.key === "ArrowRight") setWidth(width - 24)
    else return
    event.preventDefault()
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize options panel"
      aria-valuemin={RIGHT_SIDEBAR_MIN_WIDTH}
      aria-valuemax={RIGHT_SIDEBAR_MAX_WIDTH}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      className="absolute inset-y-0 left-0 z-10 w-1.5 -translate-x-1/2 cursor-col-resize bg-transparent outline-none hover:bg-border focus-visible:bg-ring"
    />
  )
}

/** The panel itself; the layout gives it no fixed positioning, so nothing hides under it. */
export function RightSidebar() {
  const { open, toggle, width, setTarget, contentCount } = useInternal()
  const hydrated = useHydrated()
  return (
    <aside
      aria-label="Options"
      data-slot="right-sidebar"
      data-state={open ? "expanded" : "collapsed"}
      style={{ width: open ? width : 48 }}
      className="relative flex h-full shrink-0 flex-col border-l bg-sidebar text-sidebar-foreground"
    >
      {open ? <ResizeHandle /> : null}
      <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b px-2">
        {open ? <span className="text-xs font-medium">Options</span> : null}
        <Button
          size="icon-xs"
          variant="ghost"
          aria-label={open ? "Collapse options panel" : "Expand options panel"}
          onPress={toggle}
        >
          {open ? <PanelRightCloseIcon /> : <PanelRightOpenIcon />}
        </Button>
      </div>
      {/* Stays mounted while collapsed: a page's panel keeps its state. */}
      <div className={open ? "flex min-h-0 flex-1 flex-col overflow-auto" : "hidden"}>
        <div
          ref={setTarget}
          className="flex flex-col gap-4 p-3"
          data-slot="right-sidebar-content"
        />
        {hydrated && contentCount === 0 ? (
          <p className="px-3 text-sm text-muted-foreground">No options for this page</p>
        ) : null}
      </div>
    </aside>
  )
}
