import { parseDate } from "@internationalized/date"
import { todayUtc } from "@kansoku-ui/api"
import { createFileRoute } from "@tanstack/react-router"

import { InsightsLibrary } from "@/features/insights/insights-library"
import { insightsSearchSchema } from "@/features/insights/search"

export const Route = createFileRoute("/_shell/insights/")({
  validateSearch: insightsSearchSchema,
  // The output depends on the connection cookie.
  headers: () => ({ "Cache-Control": "private, no-store" }),
  // One UTC date per load, so the server's render and the browser's previews agree.
  beforeLoad: () => ({ today: todayUtc().toString() }),
  loader: ({ context }) => ({ today: context.today }),
  component: Page,
})

function Page() {
  const { today } = Route.useLoaderData()
  const search = Route.useSearch()
  return <InsightsLibrary search={search} today={parseDate(today)} />
}
