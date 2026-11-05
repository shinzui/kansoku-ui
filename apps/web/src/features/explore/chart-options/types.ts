import type { MetricQuery, MetricResult } from "@kansoku-ui/api"
import type { ChartKind } from "@kansoku-ui/charts"
import type { ComponentType } from "react"

import type { MetricTabState } from "../search"

export interface ChartOptionArgs {
  kind: ChartKind
  result: MetricResult
  state: MetricTabState
  query: MetricQuery
}

/** One block of the panel. A plan adds a section file and one line in `index.ts`. */
export interface ChartOptionSection {
  id: string
  title: string
  applies: (args: ChartOptionArgs) => boolean
  Component: ComponentType<ChartOptionArgs & { onChange: (state: MetricTabState) => void }>
}
