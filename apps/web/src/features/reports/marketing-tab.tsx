import { Link } from "@tanstack/react-router"
import { useMemo } from "react"

import { links } from "@/lib/links"

import { BreakdownPanel } from "./breakdown-panel"
import { marketingBreakdowns } from "./breakdowns"
import { WEB_FIGURES } from "./figures"
import { HeadlineStrip } from "./headline-strip"
import { EngagementNotice } from "./health/engagement-notice"
import { KeyEventTiles } from "./key-events/key-event-tiles"
import { useConversionGoals, useKeyEvents } from "./key-events/use-key-events"

/** The Marketing tab: where visits come from, and how visits from each source behave. */
export function MarketingTab() {
  const { isPending } = useKeyEvents()
  const goals = useConversionGoals()
  const breakdowns = useMemo(() => marketingBreakdowns(goals), [goals])
  return (
    <div className="flex flex-col gap-4">
      <HeadlineStrip figures={WEB_FIGURES} />
      <EngagementNotice />
      <KeyEventTiles />
      <section aria-label="Acquisition" className="flex flex-col gap-2">
        {!isPending && goals.length === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="conversions-hint">
            Mark a conversion goal to see conversions by source: open an event in the{" "}
            <Link {...links.events()} className="underline underline-offset-2">
              event catalog
            </Link>{" "}
            and choose Conversion goal.
          </p>
        ) : null}
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {breakdowns.map((breakdown) => (
            <BreakdownPanel key={breakdown.id} breakdown={breakdown} tab="marketing" />
          ))}
        </div>
      </section>
    </div>
  )
}
