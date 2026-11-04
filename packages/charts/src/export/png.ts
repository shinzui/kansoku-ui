import { renderChartImage } from "@tanstack/charts/export"

/** Rasterizes a mounted chart; browser only. */
export function toPng(
  element: HTMLElement,
  { width, height, scale = 2 }: { width: number; height: number; scale?: number },
): Promise<Blob> {
  return renderChartImage(element, { width, height, scale })
}

/** Hands the browser a file to save. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement("a")
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}
