import type { CalendarDate } from "@internationalized/date"

import { AnalysisCard } from "./analysis-card"
import { AnalysisPreview } from "./analysis-preview"
import { AnalysisCardActions } from "./card-actions"
import { InsightsPage } from "./insights-page"
import type { InsightsSearch } from "./search"
import { StarterButton } from "./starter-button"

/** `/insights`: the library page with live previews, card actions and starter analyses. */
export function InsightsLibrary({
  search,
  today,
}: {
  search: InsightsSearch
  today: CalendarDate
}) {
  return (
    <InsightsPage
      search={search}
      empty={<StarterButton />}
      renderCard={(analysis) => (
        <AnalysisCard
          analysis={analysis}
          actions={<AnalysisCardActions analysis={analysis} />}
          preview={<AnalysisPreview analysis={analysis} today={today} />}
        />
      )}
    />
  )
}
