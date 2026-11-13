import type { MetricQuery, MetricResult, TimeGrain } from "@kansoku-ui/api"
import type { ChartKind, ChartOptions, PreviewForm, RankedColumn } from "@kansoku-ui/charts"

/** A fixture's answer by name; throws for a name no fixture has. */
export type FixtureOf = (name: string) => MetricResult

/** One chart to review: a named input drawn one way, at `/dev/charts?scenario=<name>`. */
export interface Scenario {
  name: string
  build: (fixture: FixtureOf) => {
    result: MetricResult
    kind: ChartKind
    options?: ChartOptions
    grain?: TimeGrain
    query?: MetricQuery
    /** Draw the result as a ranked table of this dimension instead of a chart. */
    ranked?: { dimension: string; columns: RankedColumn[]; valueHeader?: string }
    /** Draw the result as an Insights card's compact preview instead of a chart. */
    preview?: PreviewForm
  }
}
