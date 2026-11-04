import { controlledSignal } from "@tanstack/charts/interaction/signal"
import { type InteractiveColorLegendChange, interactiveColorLegend } from "@tanstack/charts/legend"

const PALETTE_SIZE = 8

/** A series' colour, cycling through the eight categorical tokens. */
export function seriesColor(index: number): string {
  return `var(--chart-${(index % PALETTE_SIZE) + 1})`
}

/**
 * The colour scale of a multi-series chart. Its domain is every series, so hiding one neither
 * recolours the rest nor changes the inferred position domains. Visibility is kept as the hidden
 * set because each kind has its own series: a funnel's are its variants, not the result's rows.
 */
export function seriesColorScale(
  labels: readonly string[],
  hidden: readonly string[],
  setHidden: (next: string[]) => void,
) {
  return {
    domain: [...labels],
    range: labels.map((_, index) => seriesColor(index)),
    legend: interactiveColorLegend({
      visible: controlledSignal<readonly string[], InteractiveColorLegendChange<string>>(
        labels.filter((label) => !hidden.includes(label)),
        (next) => setHidden(labels.filter((label) => !next.includes(label))),
      ),
      placement: "bottom" as const,
      ariaLabel: "Series visibility",
    }),
  }
}
