import { BreakdownPanel } from "./breakdown-panel"
import { MARKETING_BREAKDOWNS } from "./breakdowns"
import { WEB_FIGURES } from "./figures"
import { HeadlineStrip } from "./headline-strip"
import { KeyEventTiles } from "./key-events/key-event-tiles"

/** The Marketing tab: where visits come from, and how visits from each source behave. */
export function MarketingTab() {
  return (
    <div className="flex flex-col gap-4">
      <HeadlineStrip figures={WEB_FIGURES} />
      <KeyEventTiles />
      <section aria-label="Acquisition" className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {MARKETING_BREAKDOWNS.map((breakdown) => (
          <BreakdownPanel key={breakdown.id} breakdown={breakdown} tab="marketing" />
        ))}
      </section>
    </div>
  )
}
