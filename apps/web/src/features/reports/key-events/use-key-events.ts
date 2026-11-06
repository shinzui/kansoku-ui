import type { SavedMetric } from "@kansoku-ui/api"
import { useQuery } from "@tanstack/react-query"
import { useMemo } from "react"

import { useConnection } from "@/lib/connection"
import { allDefinitionsQuery } from "@/lib/queries"

import { type KeyEvent, keyEventsOf } from "./convention"

export interface KeyEvents {
  /** Conversion goals first, then by event name. */
  keyEvents: KeyEvent[]
  /** Saved metrics named `key:…` that are not key events, so a screen can say why. */
  unparsed: SavedMetric[]
  /** Keyed by event name. */
  byEvent: ReadonlyMap<string, KeyEvent>
  isPending: boolean
  error: Error | null
}

const EMPTY: SavedMetric[] = []

/**
 * The events marked as conversion goals, in a stable array while they do not change, so tables
 * built from them keep their identity across renders.
 */
export function useConversionGoals(): readonly string[] {
  const { keyEvents } = useKeyEvents()
  const key = keyEvents
    .filter((keyEvent) => keyEvent.role === "conversion")
    .map((keyEvent) => keyEvent.event)
    .join(",")
  return useMemo(() => (key === "" ? [] : key.split(",")), [key])
}

/** The active account's key events, read from its saved metrics. */
export function useKeyEvents(): KeyEvents {
  const { active } = useConnection()
  const { data, isPending, error } = useQuery(allDefinitionsQuery(active.id))
  const saved = data ?? EMPTY
  return useMemo(() => {
    const { keyEvents, unparsed } = keyEventsOf(saved)
    return {
      keyEvents,
      unparsed,
      byEvent: new Map(keyEvents.map((keyEvent) => [keyEvent.event, keyEvent])),
      isPending,
      error,
    }
  }, [saved, isPending, error])
}
