import { DEFAULT_TOP_N, groupKeysOf } from "@kansoku-ui/charts"
import { Input } from "@kansoku-ui/ui/components/input"
import { Label } from "@kansoku-ui/ui/components/label"
import { Switch } from "@kansoku-ui/ui/components/switch"
import { useState } from "react"

import { isCoveredRoute, routeCapabilities } from "../routes"
import type { MetricTabState } from "../search"
import type { ChartOptionArgs, ChartOptionSection } from "./types"

export const MIN_TOP = 2
export const MAX_TOP = 50

/** Folding applies to a drawn, grouped answer whose groups may be folded at all. */
function seriesLimitApplies({ kind, result, state }: ChartOptionArgs): boolean {
  if (kind === "table" || kind === "stat") return false
  if (isCoveredRoute(state.route) && routeCapabilities[state.route].measureStructured) return false
  return groupKeysOf(result).length > 0
}

const labelsApply = ({ kind }: ChartOptionArgs) => kind === "column" || kind === "bar"
const pointsApply = ({ kind }: ChartOptionArgs) => kind === "line"

function without(state: MetricTabState, key: "top"): MetricTabState {
  const { [key]: _dropped, ...rest } = state
  return rest as MetricTabState
}

/** The text is held here, so typing "1" on the way to "12" neither applies nor is refused. */
function SeriesLimit({
  state,
  onChange,
}: {
  state: MetricTabState
  onChange: (state: MetricTabState) => void
}) {
  const [draft, setDraft] = useState(state.top === undefined ? "" : String(state.top))
  const value = draft.trim() === "" ? null : Number(draft)
  const invalid = value !== null && (!Number.isInteger(value) || value < MIN_TOP || value > MAX_TOP)
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-xs" htmlFor="chart-series-limit">
        Series limit
      </Label>
      <Input
        id="chart-series-limit"
        className="h-8 text-xs"
        type="number"
        min={MIN_TOP}
        max={MAX_TOP}
        placeholder={String(DEFAULT_TOP_N)}
        aria-invalid={invalid}
        value={draft}
        onChange={(event) => {
          const text = event.target.value
          setDraft(text)
          const next = Number(text)
          if (text.trim() === "") onChange(without(state, "top"))
          else if (Number.isInteger(next) && next >= MIN_TOP && next <= MAX_TOP) {
            onChange({ ...state, top: next })
          }
        }}
      />
      {invalid ? (
        <p role="alert" className="text-xs text-destructive">
          Keep between {MIN_TOP} and {MAX_TOP} series.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">The rest fold into “(other)”.</p>
      )}
    </div>
  )
}

export const displaySection: ChartOptionSection = {
  id: "display",
  title: "Display",
  applies: (args) => seriesLimitApplies(args) || labelsApply(args) || pointsApply(args),
  Component: ({ onChange, ...args }) => {
    const { state } = args
    return (
      <div className="flex flex-col gap-2">
        {seriesLimitApplies(args) ? <SeriesLimit state={state} onChange={onChange} /> : null}
        {labelsApply(args) ? (
          <Switch
            size="sm"
            className="text-xs"
            isSelected={state.labels === true}
            onChange={(labels) => onChange({ ...state, labels })}
          >
            Data labels
          </Switch>
        ) : null}
        {pointsApply(args) ? (
          <Switch
            size="sm"
            className="text-xs"
            isSelected={state.points === true}
            onChange={(points) => onChange({ ...state, points })}
          >
            Points on lines
          </Switch>
        ) : null}
      </div>
    )
  },
}
