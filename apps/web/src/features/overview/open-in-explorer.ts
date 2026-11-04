import { type MetricQuery, toSearch } from "@kansoku-ui/api"
import type { ChartKind } from "@kansoku-ui/charts"
import { useNavigate } from "@tanstack/react-router"
import { useCallback } from "react"

import { links } from "@/lib/links"
import { openTab } from "@/shell/tabs/store"

/** Opens a query in a metric tab, whose flat state is the query's fields plus chart options. */
export function useOpenInExplorer() {
  const navigate = useNavigate()
  return useCallback(
    (query: MetricQuery, kind: ChartKind, title?: string) => {
      const id = openTab("metric", { ...toSearch(query), kind }, title)
      void navigate(links.explore(id))
    },
    [navigate],
  )
}
