import { parseDate } from "@internationalized/date"
import { createFileRoute } from "@tanstack/react-router"

import { prefetchHeadlines } from "@/features/reports/prefetch"
import { resolveReport } from "@/features/reports/report-context"
import { WebTab } from "@/features/reports/web-tab"
import { getActiveConnectionId } from "@/server/kansoku"

export const Route = createFileRoute("/_shell/reports/")({
  loaderDeps: ({ search: { from, to, filter, team } }) => ({ from, to, filter, team }),
  loader: async ({ context: { queryClient, today }, deps }) => {
    const connectionId = await getActiveConnectionId()
    if (connectionId) {
      await prefetchHeadlines(queryClient, connectionId, resolveReport(deps, parseDate(today)))
    }
  },
  component: WebTab,
})
