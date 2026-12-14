import { parseDate } from "@internationalized/date"
import { createFileRoute } from "@tanstack/react-router"

import { prefetchHeadlines } from "@/features/reports/prefetch"
import { resolveReport } from "@/features/reports/report-context"
import { segmentOf, segmentSearchSchema } from "@/features/reports/segment"
import { SegmentPage, segmentReport } from "@/features/reports/segment-page"
import { getActiveConnectionId } from "@/server/kansoku"

export const Route = createFileRoute("/_shell/reports/segment")({
  validateSearch: segmentSearchSchema,
  loaderDeps: ({ search: { from, to, filter, team, dimension, value, tab } }) => ({
    from,
    to,
    filter,
    team,
    dimension,
    value,
    tab,
  }),
  loader: async ({ context: { queryClient, today }, deps }) => {
    const connectionId = await getActiveConnectionId()
    const segment = segmentOf(deps)
    if (connectionId && segment) {
      const report = segmentReport(resolveReport(deps, parseDate(today)), segment)
      // The headline and key-event tiles, under the segment's filter.
      await prefetchHeadlines(queryClient, connectionId, report)
    }
  },
  component: Page,
})

function Page() {
  const search = Route.useSearch()
  return <SegmentPage search={search} />
}
