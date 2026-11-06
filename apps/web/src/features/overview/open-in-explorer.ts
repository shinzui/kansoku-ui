import { type MetricQuery, type MetricQuerySearch, toSearch } from "@kansoku-ui/api"
import type { ChartKind } from "@kansoku-ui/charts"
import { useNavigate } from "@tanstack/react-router"
import { useCallback } from "react"

import type { MetricTabState } from "@/features/explore/search"
import { links } from "@/lib/links"
import { openTab } from "@/shell/tabs/store"

/**
 * Opens a query in a metric tab, whose flat state is the query's fields plus chart options;
 * `chart` adds more of them, such as `compare: true` for the previous period.
 */
export function useOpenInExplorer() {
  const navigate = useNavigate()
  return useCallback(
    (
      query: MetricQuery,
      kind: ChartKind,
      title?: string,
      chart?: Omit<MetricTabState, keyof MetricQuerySearch | "kind">,
    ) => {
      const id = openTab("metric", { ...toSearch(query), kind, ...chart }, title)
      void navigate(links.explore(id))
    },
    [navigate],
  )
}
