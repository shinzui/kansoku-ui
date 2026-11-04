import { isRatioDefinition, type SavedMetric, todayUtc } from "@kansoku-ui/api"
import { useNavigate } from "@tanstack/react-router"
import { useCallback } from "react"

import { links } from "@/lib/links"
import { openTab } from "@/shell/tabs/store"

/** A metric tab running a saved definition; its saved grouping and grain show as overrides. */
export function useRunInExplorer() {
  const navigate = useNavigate()
  return useCallback(
    (saved: SavedMetric) => {
      const today = todayUtc()
      const { definition } = saved
      const overrides = isRatioDefinition(definition)
        ? {}
        : {
            ...(definition.groupBy.length > 0 ? { groupBy: definition.groupBy } : {}),
            timeGrain: definition.timeGrain ?? "day",
          }
      const id = openTab(
        "metric",
        {
          route: "custom",
          metric: definition.name,
          from: today.subtract({ days: 30 }).toString(),
          to: today.toString(),
          filters: [],
          ...overrides,
        },
        definition.name,
      )
      void navigate(links.explore(id))
    },
    [navigate],
  )
}
