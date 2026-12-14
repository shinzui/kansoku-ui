import { parseDate } from "@internationalized/date"
import { createFileRoute } from "@tanstack/react-router"

import { HealthTab } from "@/features/reports/health-tab"
import { prefetchHealth } from "@/features/reports/health/prefetch"
import { resolveReport } from "@/features/reports/report-context"
import { reportPeriodPolicy } from "@/features/reports/search"
import { getActiveConnectionId } from "@/server/kansoku"

export const Route = createFileRoute("/_shell/reports/health")({
  loaderDeps: ({ search: { from, to, filter, team } }) => ({ from, to, filter, team }),
  loader: async ({ context: { queryClient, today }, deps }) => {
    const connectionId = await getActiveConnectionId()
    if (connectionId) {
      await prefetchHealth(
        queryClient,
        connectionId,
        resolveReport(deps, parseDate(today), reportPeriodPolicy("/reports/health")),
      )
    }
  },
  component: HealthTab,
})
