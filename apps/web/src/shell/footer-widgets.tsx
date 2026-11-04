import { Button } from "@kansoku-ui/ui/components/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@kansoku-ui/ui/components/select"
import { Tooltip, TooltipTrigger } from "@kansoku-ui/ui/components/tooltip"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { cn } from "cn"
import { MonitorIcon, MoonIcon, RefreshCwIcon, SunIcon } from "lucide-react"
import { useEffect, useMemo, useState, useSyncExternalStore } from "react"

import { useConnection } from "@/lib/connection"
import { formatRelativeTime } from "@/lib/format"
import { connectionKey, healthQuery, invalidateConnection } from "@/lib/queries"
import type { HealthView } from "@/server/kansoku"

import { useRightSheet } from "./right-sheet"
import { type Theme, useTheme } from "./theme"

export function ConnectionSwitcher() {
  const { active, all, switchTo } = useConnection()
  if (all.length < 2) {
    return (
      <span data-testid="connection">
        {active.name} · {active.host}
      </span>
    )
  }
  return (
    <Select aria-label="Connection" value={active.id} onChange={(id) => void switchTo(String(id))}>
      <SelectTrigger size="sm" className="h-5 border-none bg-transparent px-1 text-xs shadow-none">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {all.map((connection) => (
          <SelectItem key={connection.id} id={connection.id} textValue={connection.name}>
            {connection.name} · {connection.host}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export type HealthState = "healthy" | "degraded" | "down" | "unknown"

/** Green when ready, amber when live but not ready, red when unreachable. */
export function healthStateOf(view: HealthView | undefined, failed: boolean): HealthState {
  if (failed) return "down"
  if (!view) return "unknown"
  if (view.ready.state === "ok") return "healthy"
  return view.live.state === "ok" ? "degraded" : "down"
}

const HEALTH_LABEL: Record<HealthState, string> = {
  healthy: "kansoku is healthy",
  degraded: "kansoku is live but not ready",
  down: "kansoku is unreachable",
  unknown: "checking kansoku",
}

const HEALTH_COLOR: Record<HealthState, string> = {
  healthy: "bg-emerald-500",
  degraded: "bg-amber-500",
  down: "bg-red-500",
  unknown: "bg-muted-foreground",
}

export function HealthDot() {
  const { active } = useConnection()
  const { data, isError } = useQuery(healthQuery(active.id))
  const state = healthStateOf(data, isError)
  const failing = data?.ready.state === "ok" ? null : data?.ready
  return (
    <TooltipTrigger>
      <span
        role="img"
        tabIndex={0}
        aria-label={HEALTH_LABEL[state]}
        data-testid="health-dot"
        data-health={state}
        className={cn("inline-block size-2 rounded-full outline-none", HEALTH_COLOR[state])}
      />
      <Tooltip>
        {HEALTH_LABEL[state]}
        {failing?.check ? ` (${failing.check}` : ""}
        {failing?.check && failing.failingSince ? ` since ${failing.failingSince}` : ""}
        {failing?.check ? ")" : ""}
      </Tooltip>
    </TooltipTrigger>
  )
}

/** Ticks a relative label without re-rendering anything else. */
function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])
  return now
}

export function RefreshedAgo() {
  const { active } = useConnection()
  const queryClient = useQueryClient()
  const cache = queryClient.getQueryCache()
  const key = useMemo(() => connectionKey(active.id), [active.id])
  const updatedAt = useSyncExternalStore(
    (listener) => cache.subscribe(listener),
    () =>
      cache
        .findAll({ queryKey: key })
        .reduce((latest, query) => Math.max(latest, query.state.dataUpdatedAt), 0),
    () => 0,
  )
  const now = useNow(15_000)
  const label = updatedAt === 0 ? "—" : formatRelativeTime(updatedAt, Math.max(now, updatedAt))
  return (
    <span className="flex items-center gap-1" data-testid="refreshed">
      <span>refreshed {label}</span>
      <Button
        size="icon-xs"
        variant="ghost"
        className="size-5"
        aria-label="Refresh all data"
        onPress={() => void invalidateConnection(queryClient, active.id)}
      >
        <RefreshCwIcon className="size-3" />
      </Button>
    </span>
  )
}

const NEXT_THEME: Record<Theme, Theme> = { light: "dark", dark: "system", system: "light" }
const THEME_ICON = { light: SunIcon, dark: MoonIcon, system: MonitorIcon }

export function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const Icon = THEME_ICON[theme]
  return (
    <Button
      size="icon-xs"
      variant="ghost"
      className="size-5"
      aria-label={`Theme: ${theme}`}
      data-testid="theme-toggle"
      onPress={() => setTheme(NEXT_THEME[theme])}
    >
      <Icon className="size-3" />
    </Button>
  )
}

export function VersionButton() {
  const { open } = useRightSheet()
  return (
    <button
      type="button"
      data-testid="version"
      className="rounded-sm px-1 outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring"
      onClick={() => open({ kind: "about", ref: "app" })}
    >
      v{__APP_VERSION__} · {__GIT_COMMIT__}
    </button>
  )
}
