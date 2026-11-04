import { Outlet, useLocation, useNavigate } from "@tanstack/react-router"
import { useEffect, useRef } from "react"

import { Footer } from "./footer"
import { sectionForPathname } from "./navigation"
import { Rail } from "./rail"
import { RightSheetOutlet, useRightSheet } from "./right-sheet"
import { RightSidebar, RightSidebarProvider } from "./right-sidebar"
import { ShortcutsDialog, useGlobalShortcuts } from "./shortcuts"
import { hydrateTabs } from "./tabs/store"

/** The sheet shows a detail in the context of the page that opened it: a new section drops it. */
function useSheetScopedToSection() {
  const navigate = useNavigate()
  const { current } = useRightSheet()
  const pathname = useLocation({ select: (location) => location.pathname })
  const section = sectionForPathname(pathname).id
  const previous = useRef(section)
  useEffect(() => {
    if (previous.current === section) return
    previous.current = section
    if (current) {
      void navigate({
        to: ".",
        search: (search: Record<string, unknown>) => ({ ...search, sheet: undefined }),
        replace: true,
      } as never)
    }
  }, [section, current, navigate])
}

function ShellFrame() {
  useGlobalShortcuts()
  useSheetScopedToSection()
  useEffect(hydrateTabs, [])
  return (
    <div className="flex h-svh w-full overflow-hidden">
      <Rail />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1">
          <main className="min-w-0 flex-1 overflow-auto">
            <Outlet />
          </main>
          <RightSidebar />
        </div>
        <Footer />
      </div>
      <RightSheetOutlet />
      <ShortcutsDialog />
    </div>
  )
}

export function AppShell({
  layout,
}: {
  layout: { rightSidebarOpen: boolean; rightSidebarWidth: number }
}) {
  return (
    <RightSidebarProvider
      initialOpen={layout.rightSidebarOpen}
      initialWidth={layout.rightSidebarWidth}
    >
      <ShellFrame />
    </RightSidebarProvider>
  )
}
