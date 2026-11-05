import type { MetricResult, TimeGrain } from "@kansoku-ui/api"

import { METRIC_PART_KEY, partKeyOf, splitParts } from "../compose"
import type { ValueKind } from "../format"
import type { ChartOptions } from "../options"
import { type Series, seriesKeyOf, toSeries } from "./series"

/** One plot in a stack: its own y-axis and units, on the time axis all of them share. */
export interface Panel {
  title: string
  valueKind: ValueKind
  series: Series[]
}

const titleOfMeasure = (measure: string) => measure.replaceAll("_", " ")

function measurePanels(
  result: MetricResult,
  options: Pick<ChartOptions, "seriesKinds" | "valueKind">,
  grain: TimeGrain | undefined,
): Panel[] {
  const fallback = options.valueKind ?? "count"
  const panels = new Map<ValueKind, { measures: Set<string>; series: Series[] }>()
  for (const series of toSeries(result, { topN: null, ...(grain ? { grain } : {}) })) {
    const measure = series.group.measure ?? ""
    const valueKind = options.seriesKinds?.[measure] ?? fallback
    const panel = panels.get(valueKind) ?? { measures: new Set<string>(), series: [] }
    panel.measures.add(measure)
    panel.series.push(series)
    panels.set(valueKind, panel)
  }
  return [...panels].map(([valueKind, { measures, series }]) => ({
    title: [...measures].map(titleOfMeasure).join(", "),
    valueKind,
    series,
  }))
}

function metricPanels(
  result: MetricResult,
  options: Pick<ChartOptions, "partMeta" | "valueKind">,
  grain: TimeGrain | undefined,
): Panel[] {
  return splitParts(result, METRIC_PART_KEY).map(({ label, result: part }) => {
    const series = toSeries(part, { topN: null, ...(grain ? { grain } : {}) })
    return {
      title: label,
      valueKind: options.partMeta?.[label]?.valueKind ?? options.valueKind ?? "count",
      series: series.map((one) =>
        one.key === "value"
          ? // An ungrouped part's one series is the part: it should not be named after its route.
            { ...one, key: label, label, group: { [METRIC_PART_KEY]: label } }
          : // A group keeps its name, and so its colour, in every panel; its key finds its point.
            {
              ...one,
              key: seriesKeyOf({ [METRIC_PART_KEY]: label, ...one.group }, [
                METRIC_PART_KEY,
                ...Object.keys(one.group),
              ]),
              group: { [METRIC_PART_KEY]: label, ...one.group },
            },
      ),
    }
  })
}

/**
 * An answer divided by unit: a composed answer into its parts, and a stickiness answer into a panel
 * per value kind, so a ratio is not a flat line on the floor beside counts in the hundreds.
 */
export function toPanels(
  result: MetricResult,
  options: Pick<ChartOptions, "partMeta" | "seriesKinds" | "valueKind"> = {},
  grain?: TimeGrain,
): Panel[] {
  return partKeyOf(result) === METRIC_PART_KEY
    ? metricPanels(result, options, grain)
    : measurePanels(result, options, grain)
}
