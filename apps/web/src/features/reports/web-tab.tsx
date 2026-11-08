import { BreakdownPanel } from "./breakdown-panel"
import { WEB_BREAKDOWNS } from "./breakdowns"
import { WEB_FIGURES } from "./figures"
import { HeadlineStrip } from "./headline-strip"
import { EngagementNotice } from "./health/engagement-notice"
import { KeyEventTiles } from "./key-events/key-event-tiles"
import { MainChart } from "./main-chart"

/** The Web tab: traffic for the period, where it went, and on what. */
export function WebTab() {
  return (
    <div className="flex flex-col gap-4">
      <HeadlineStrip figures={WEB_FIGURES} />
      <EngagementNotice />
      <KeyEventTiles />
      <MainChart />
      <section aria-label="Breakdowns" className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        {WEB_BREAKDOWNS.map((breakdown) => (
          <BreakdownPanel key={breakdown.id} breakdown={breakdown} tab="web" />
        ))}
      </section>
    </div>
  )
}
