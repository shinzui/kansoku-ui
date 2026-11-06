import { parseDate } from "@internationalized/date"
import { createFileRoute } from "@tanstack/react-router"

import { WEB_FIGURES } from "@/features/reports/figures"
import { keyEventsOf } from "@/features/reports/key-events/convention"
import { keyEventFigures } from "@/features/reports/key-events/figures"
import { prefetchFigures, resolveReport } from "@/features/reports/report-context"
import { WebTab } from "@/features/reports/web-tab"
import { allDefinitionsQuery } from "@/lib/queries"
import { getActiveConnectionId } from "@/server/kansoku"

export const Route = createFileRoute("/_shell/reports/")({
  loaderDeps: ({ search: { from, to, filter } }) => ({ from, to, filter }),
  loader: async ({ context: { queryClient, today }, deps }) => {
    const connectionId = await getActiveConnectionId()
    if (connectionId) {
      const report = resolveReport(deps, parseDate(today))
      // The key events are saved metrics: read them, then their tiles' queries, so their rates are
      // in the server HTML too. A failure is left for the tiles to render.
      const keyEvents = queryClient
        .fetchQuery({ ...allDefinitionsQuery(connectionId), retry: false })
        .then((saved) =>
          prefetchFigures(
            queryClient,
            connectionId,
            keyEventFigures(keyEventsOf(saved).keyEvents),
            report,
          ),
        )
        .catch(() => undefined)
      await Promise.all([
        prefetchFigures(queryClient, connectionId, WEB_FIGURES, report),
        keyEvents,
      ])
    }
  },
  component: WebTab,
})
