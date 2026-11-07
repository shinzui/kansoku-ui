import { parseDate } from "@internationalized/date"
import { todayUtc } from "@kansoku-ui/api"
import { createFileRoute } from "@tanstack/react-router"

import { OverviewPage } from "@/features/overview/overview-page"
import { OVERVIEW_TILES, overviewRange, overviewTileQueries } from "@/features/overview/queries"
import { metricQuery } from "@/lib/queries"
import { getActiveConnectionId } from "@/server/kansoku"

export const Route = createFileRoute("/_shell/")({
  // The output depends on the connection cookie.
  headers: () => ({ "Cache-Control": "private, no-store" }),
  loader: async ({ context: { queryClient } }) => {
    // Computed once here and passed on, so the component builds identical query keys.
    const today = todayUtc().toString()
    const connectionId = await getActiveConnectionId()
    if (connectionId) {
      const { current } = overviewRange(parseDate(today))
      // Prefetch, not ensure: one failing tile renders its own problem, not an error page.
      await Promise.all(
        OVERVIEW_TILES.flatMap((tile) => overviewTileQueries(tile, current)).map((query) =>
          queryClient.prefetchQuery({
            ...metricQuery(connectionId, query),
            retry: false,
          }),
        ),
      )
    }
    return { today }
  },
  component: Page,
})

function Page() {
  const { today } = Route.useLoaderData()
  return <OverviewPage today={parseDate(today)} />
}
