import { createChartScene, renderChartSvg } from "@tanstack/charts"

/** A deterministic vector file of a definition at an explicit size, without the DOM. */
export function toSvg(
  definition: unknown,
  { width, height, ariaLabel = "Chart" }: { width: number; height: number; ariaLabel?: string },
): string {
  const scene = createChartScene(definition as never, { width, height })
  // The serializer draws for a responsive host; a file has an intrinsic size.
  return renderChartSvg(scene, { ariaLabel }).replace(
    'width="100%" height="100%"',
    `width="${width}" height="${height}"`,
  )
}
