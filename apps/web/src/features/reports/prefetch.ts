import type { QueryClient } from "@tanstack/react-query"

import { allDefinitionsQuery } from "@/lib/queries"

import { WEB_FIGURES } from "./figures"
import { keyEventsOf } from "./key-events/convention"
import { keyEventFigures } from "./key-events/figures"
import { prefetchFigures, type ReportState } from "./report-context"

/**
 * What a tab's loader prefetches on the server: the headline tiles and, once the account's saved
 * metrics are read, the key-event tiles, so every rate is in the server HTML. A failure is left
 * for the tile to render.
 */
export async function prefetchHeadlines(
  queryClient: QueryClient,
  connectionId: string,
  report: ReportState,
): Promise<void> {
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
  await Promise.all([prefetchFigures(queryClient, connectionId, WEB_FIGURES, report), keyEvents])
}
