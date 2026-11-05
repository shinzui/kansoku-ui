import { displaySection } from "./display"
import { overlaysSection } from "./overlays"
import type { ChartOptionSection } from "./types"

export type { ChartOptionArgs, ChartOptionSection } from "./types"

/** Options too detailed for a toolbar switch, in panel order. */
export const CHART_OPTION_SECTIONS: ChartOptionSection[] = [displaySection, overlaysSection]
