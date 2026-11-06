import { WEB_FIGURES } from "./figures"
import { HeadlineStrip } from "./headline-strip"
import { MainChart } from "./main-chart"

/** The Web tab: traffic for the period, where it went, and on what. */
export function WebTab() {
  return (
    <div className="flex flex-col gap-4">
      <HeadlineStrip figures={WEB_FIGURES} />
      <MainChart />
    </div>
  )
}
