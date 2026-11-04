import { Button } from "@kansoku-ui/ui/components/button"
import { Kbd } from "@kansoku-ui/ui/components/kbd"

import {
  ConnectionSwitcher,
  HealthDot,
  RefreshedAgo,
  ThemeToggle,
  VersionButton,
} from "./footer-widgets"
import { setShortcutsOpen } from "./shortcuts"

/** The sticky bottom bar: what am I looking at, is it healthy, how fresh is it. */
export function Footer() {
  return (
    <footer
      data-slot="footer"
      className="flex h-7 shrink-0 items-center gap-3 border-t bg-sidebar px-2 text-xs text-sidebar-foreground"
    >
      <ConnectionSwitcher />
      <HealthDot />
      <RefreshedAgo />
      <div className="flex-1" />
      <ThemeToggle />
      <VersionButton />
      <Button
        size="xs"
        variant="ghost"
        aria-label="Keyboard shortcuts"
        onPress={() => setShortcutsOpen(true)}
      >
        <Kbd>?</Kbd>
      </Button>
    </footer>
  )
}
