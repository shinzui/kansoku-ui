import { ErrorReport } from "./health/error-report"
import { VitalsSection } from "./health/vitals-section"

/**
 * The Health tab: whether the site is broken or slow. A column of sections, each owning its
 * figures: the error report, then the web vitals.
 */
export function HealthTab() {
  return (
    <div className="flex flex-col gap-6" data-testid="health-tab">
      <ErrorReport />
      <VitalsSection />
    </div>
  )
}
