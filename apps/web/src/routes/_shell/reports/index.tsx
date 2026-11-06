import { parseDate } from "@internationalized/date"
import { createFileRoute } from "@tanstack/react-router"

import { WEB_FIGURES } from "@/features/reports/figures"
import { prefetchFigures, resolveReport } from "@/features/reports/report-context"
import { WebTab } from "@/features/reports/web-tab"
import { getActiveConnectionId } from "@/server/kansoku"

export const Route = createFileRoute("/_shell/reports/")({
  loaderDeps: ({ search: { from, to, filter } }) => ({ from, to, filter }),
  loader: async ({ context: { queryClient, today }, deps }) => {
    const connectionId = await getActiveConnectionId()
    if (connectionId) {
      await prefetchFigures(
        queryClient,
        connectionId,
        WEB_FIGURES,
        resolveReport(deps, parseDate(today)),
      )
    }
  },
  component: WebTab,
})
