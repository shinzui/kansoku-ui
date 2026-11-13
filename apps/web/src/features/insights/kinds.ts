import type { AnalysisKind } from "@kansoku-ui/api"
import { ChartLineIcon, FilterIcon, type LucideIcon, RepeatIcon } from "lucide-react"

import type { SaveableTabKind } from "./document"

/**
 * How each kind looks wherever it appears: the icons are the tab kinds' own
 * (`features/explore/register.ts` and `features/analyses/register.ts`).
 */
export const ANALYSIS_KINDS: readonly {
  kind: AnalysisKind
  tabKind: SaveableTabKind
  label: string
  blurb: string
  icon: LucideIcon
}[] = [
  {
    kind: "trends",
    tabKind: "metric",
    label: "Trends",
    blurb: "Counts, unique users or sums of any event over time.",
    icon: ChartLineIcon,
  },
  {
    kind: "funnel",
    tabKind: "funnel",
    label: "Funnel",
    blurb: "How many people complete a sequence of steps.",
    icon: FilterIcon,
  },
  {
    kind: "retention",
    tabKind: "retention",
    label: "Retention",
    blurb: "How many people come back after their first visit.",
    icon: RepeatIcon,
  },
]

export function kindInfo(kind: AnalysisKind) {
  return (
    ANALYSIS_KINDS.find((entry) => entry.kind === kind) ??
    (ANALYSIS_KINDS[0] as (typeof ANALYSIS_KINDS)[number])
  )
}
