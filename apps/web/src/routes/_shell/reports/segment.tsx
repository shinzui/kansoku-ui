import { parseDate } from "@internationalized/date"
import { createFileRoute } from "@tanstack/react-router"

import { WEB_FIGURES } from "@/features/reports/figures"
import { prefetchFigures, resolveReport } from "@/features/reports/report-context"
import { segmentOf, segmentSearchSchema } from "@/features/reports/segment"
import { SegmentPage, segmentReport } from "@/features/reports/segment-page"
import { getActiveConnectionId } from "@/server/kansoku"

export const Route = createFileRoute("/_shell/reports/segment")({
  validateSearch: segmentSearchSchema,
  loaderDeps: ({ search: { from, to, filter, dimension, value, tab } }) => ({
    from,
    to,
    filter,
    dimension,
    value,
    tab,
  }),
  loader: async ({ context: { queryClient, today }, deps }) => {
    const connectionId = await getActiveConnectionId()
    const segment = segmentOf(deps)
    if (connectionId && segment) {
      const report = segmentReport(resolveReport(deps, parseDate(today)), segment)
      await prefetchFigures(queryClient, connectionId, WEB_FIGURES, report)
    }
  },
  component: Page,
})

function Page() {
  const search = Route.useSearch()
  return <SegmentPage search={search} />
}
