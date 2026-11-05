import { rect, ruleX, text } from "@tanstack/charts"
import { scaleLinear } from "d3-scale"

import type { ChartBand } from "../options"
import { bucketOf } from "../transform/overlays"
import type { DefinitionContext } from "./shared"

const BAND_OPACITY = 0.08
const NOTE_LENGTH = 40

const dayOf = (bucket: string) => bucket.slice(0, 10)

/** The highest value on the plot, where a mark that belongs at the top is anchored. */
function topOf(context: DefinitionContext): number {
  const values = [
    ...context.rows.flatMap((row) => (row.value === null ? [] : [row.value])),
    ...(context.options.referenceLines ?? []).map((line) => line.value),
    ...(context.options.bands ?? []).flatMap((band) => (band.axis === "y" ? [band.to] : [])),
  ]
  return values.length === 0 ? 0 : Math.max(...values)
}

interface BandBox {
  key: string
  x1: unknown
  x2: unknown
  y1: number
  y2: number
  label: string
  labelY: number
}

/**
 * Round numbers past the data on the value axis. A box to these bounds decides the axis's own
 * domain, so a date band fills the plot's height. In 1.1.0 a `rect` bounded on one axis alone falls
 * back to a non-date x, which a time scale refuses.
 */
function plotBounds(context: DefinitionContext): [number, number] {
  const values = context.rows.flatMap((row) => (row.value === null ? [] : [row.value]))
  const [low = 0, high = 0] = scaleLinear()
    .domain([Math.min(0, ...values), topOf(context)])
    .nice()
    .domain()
  return [low, high]
}

/** A band as a box on this chart's axes, clipped to what is visible; null when it is not. */
function bandBox(
  band: ChartBand,
  index: number,
  context: DefinitionContext,
  positionOf: (bucket: string) => unknown,
): BandBox | null {
  const buckets = context.bucketLabels
  const first = buckets[0]
  const last = buckets.at(-1)
  if (first === undefined || last === undefined) return null
  const label = band.label ?? ""
  if (band.axis === "y") {
    return {
      key: `band-${index}`,
      x1: positionOf(first),
      x2: positionOf(last),
      y1: band.from,
      y2: band.to,
      label,
      labelY: band.to,
    }
  }
  const [low, high] = plotBounds(context)
  // Half-open: a band to the 8th covers up to the 7th.
  const inside = buckets.filter((bucket) => dayOf(bucket) >= band.from && dayOf(bucket) < band.to)
  const from = inside[0]
  const to = inside.at(-1)
  if (from === undefined || to === undefined) return null
  return {
    key: `band-${index}`,
    x1: positionOf(from),
    x2: positionOf(to),
    y1: low,
    y2: high,
    label,
    labelY: high,
  }
}

function bandBoxes(context: DefinitionContext, positionOf: (bucket: string) => unknown) {
  return (context.options.bands ?? []).flatMap((band, index) => {
    const box = bandBox(band, index, context, positionOf)
    return box ? [box] : []
  })
}

/** Behind the series, in `currentColor`. */
export function bandMarks(context: DefinitionContext, positionOf: (bucket: string) => unknown) {
  const boxes = bandBoxes(context, positionOf)
  if (boxes.length === 0) return []
  return [
    rect(boxes, {
      id: "bands",
      x1: "x1",
      x2: "x2",
      y1: "y1",
      y2: "y2",
      key: "key",
      fill: "currentColor",
      fillOpacity: BAND_OPACITY,
    } as never),
  ]
}

/** In front of the series, which would otherwise hide a label inside a band's top-left corner. */
export function bandLabelMarks(
  context: DefinitionContext,
  positionOf: (bucket: string) => unknown,
) {
  const labelled = bandBoxes(context, positionOf).filter((box) => box.label)
  if (labelled.length === 0) return []
  return [
    text(labelled, {
      id: "band-labels",
      x: "x1",
      y: "labelY",
      text: "label",
      dx: 4,
      dy: 12,
      anchor: "start",
      fill: "currentColor",
      fontSize: 10,
    } as never),
  ]
}

function shortened(note: string): string {
  return note.length > NOTE_LENGTH ? `${note.slice(0, NOTE_LENGTH)}…` : note
}

/**
 * A dashed rule with its text written along it. The downloads serialize the chart's SVG only, so a
 * note drawn inside the plot is exported with it, where a list beside the chart would be lost.
 */
export function annotationMarks(
  context: DefinitionContext,
  positionOf: (bucket: string) => unknown,
) {
  const notes = (context.options.annotations ?? []).flatMap((note, index) => {
    const bucket = bucketOf(note.at, context.grain, context.bucketLabels)
    return bucket === null
      ? []
      : [{ key: `note-${index}`, x: positionOf(bucket), text: shortened(note.text) }]
  })
  if (notes.length === 0) return []
  const top = topOf(context)
  return [
    ruleX(notes, {
      id: "notes",
      x: "x",
      stroke: "currentColor",
      strokeOpacity: 0.5,
      strokeDasharray: "2 3",
    } as never),
    text(notes, {
      id: "note-labels",
      x: "x",
      y: () => top,
      text: "text",
      rotate: 90,
      dx: 10,
      dy: 4,
      anchor: "start",
      fill: "currentColor",
      fontSize: 10,
    } as never),
  ]
}

/** What a chart's caption says about a derived series. */
export function overlayCaption(
  options: { cumulative?: boolean | undefined; movingAverage?: number | undefined },
  windowName: string | null,
  unit: string,
): string | null {
  if (options.cumulative) return "Running total over the range"
  if (options.movingAverage && windowName) {
    return `${windowName} moving average; no average where a ${unit} is missing`
  }
  return null
}
