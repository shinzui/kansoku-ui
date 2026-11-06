import { ErrorState } from "@kansoku-ui/charts"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { Link } from "@tanstack/react-router"
import { useMemo } from "react"

import { links } from "@/lib/links"

import { HeadlineStrip } from "../headline-strip"
import { keyEventFigures } from "./figures"
import { useKeyEvents } from "./use-key-events"

/** A second row of tiles: "Converted" and one per key event, or how to mark one. */
export function KeyEventTiles() {
  const { keyEvents, isPending, error } = useKeyEvents()
  const figures = useMemo(() => keyEventFigures(keyEvents), [keyEvents])
  if (error) return <ErrorState error={error} />
  if (isPending) return <Skeleton className="h-32 w-full" />
  if (figures.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="key-events-empty">
        No key events yet. Mark an event as a conversion goal from its page in the{" "}
        <Link {...links.events()} className="underline underline-offset-2">
          event catalog
        </Link>
        .
      </p>
    )
  }
  return <HeadlineStrip figures={figures} label="Key events" />
}
