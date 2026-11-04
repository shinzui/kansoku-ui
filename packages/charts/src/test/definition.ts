import type { MetricResult } from "@kansoku-ui/api"

import { rowsOf } from "../definitions/shared"
import { temporalDefinition } from "../definitions/temporal"
import { toSeries } from "../transform/series"

/** A line definition outside React, for scene and SVG tests. */
export function lineDefinitionFor(result: MetricResult) {
  const series = toSeries(result)
  return temporalDefinition("line", {
    series,
    rows: rowsOf(series),
    bucketLabels: [],
    options: {},
    grain: "day",
    valueKind: "count",
    hidden: [],
    setHidden: () => {},
  })
}
