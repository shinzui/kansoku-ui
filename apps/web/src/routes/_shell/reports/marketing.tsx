import { parseDate } from "@internationalized/date"
import { createFileRoute } from "@tanstack/react-router"

import { MarketingTab } from "@/features/reports/marketing-tab"
import { prefetchHeadlines } from "@/features/reports/prefetch"
import { resolveReport } from "@/features/reports/report-context"
import { getActiveConnectionId } from "@/server/kansoku"

export const Route = createFileRoute("/_shell/reports/marketing")({
  loaderDeps: ({ search: { from, to, filter, team } }) => ({ from, to, filter, team }),
  loader: async ({ context: { queryClient, today }, deps }) => {
    const connectionId = await getActiveConnectionId()
    if (connectionId) {
      await prefetchHeadlines(queryClient, connectionId, resolveReport(deps, parseDate(today)))
    }
  },
  component: MarketingTab,
})
