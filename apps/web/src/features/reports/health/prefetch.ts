import type { QueryClient } from "@tanstack/react-query"

import type { ReportFigure } from "../figures"
import { prefetchFigures, type ReportState } from "../report-context"
import { ERROR_FIGURES } from "./errors"
import { VITAL_FIGURES } from "./vitals"

/**
 * Every headline figure of the Health tab, in the order its sections draw them. The tab's loader
 * prefetches them all, so their numbers are in the server HTML.
 */
export const HEALTH_FIGURES: readonly ReportFigure[] = [...ERROR_FIGURES, ...VITAL_FIGURES]

/** What the Health tab's loader prefetches on the server; a failure is left for the tile. */
export async function prefetchHealth(
  queryClient: QueryClient,
  connectionId: string,
  report: ReportState,
): Promise<void> {
  await prefetchFigures(queryClient, connectionId, HEALTH_FIGURES, report)
}
