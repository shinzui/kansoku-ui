import {
  acceptsSessionDimensions,
  acceptsUserFilter,
  acceptsWholeRange,
  type FilterGroup,
  isConversionMeasure,
  isSessionDimension,
  isWholeRange,
  type MetricQuery,
  percentileLabel,
  QUANTILE_PRESETS,
  todayUtc,
} from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import { Input } from "@kansoku-ui/ui/components/input"
import { Label } from "@kansoku-ui/ui/components/label"
import { Switch } from "@kansoku-ui/ui/components/switch"
import { useQuery } from "@tanstack/react-query"
import { useMemo, useState } from "react"

import { useConnection } from "@/lib/connection"
import { definitionsQuery } from "@/lib/queries"
import { hasSheetKind, useRightSheet } from "@/shell/right-sheet"

import { activeComposition, type CompositionBy, registeredCompositions } from "./composition"
import { DateRangeControl } from "./date-range-control"
import { NO_DIMENSION, DimensionPicker } from "./dimension-picker"
import { selectedEventsOf } from "./dimensions"
import { EventPicker } from "./event-picker"
import { FilterEditor } from "./filter-editor"
import {
  COVERED_ROUTES,
  type CoveredRoute,
  grainsFor,
  isCoveredRoute,
  routeCapabilities,
} from "./routes"
import type { MetricTabState } from "./search"
import { SimpleSelect } from "./simple-select"

/** Filters a route accepts: only page views, users and custom select events by their visit. */
function filtersFor(route: CoveredRoute, filters: MetricTabState["filters"]) {
  if (acceptsSessionDimensions(route)) return filters
  return filters.filter(
    (group) =>
      !group.terms.some((term) => "dimension" in term && isSessionDimension(term.dimension)),
  )
}

/**
 * A fresh state for a route: the range and filters carry over, route options do not, and nor do
 * visit filters on a route that does not take them.
 */
export function stateForRoute(state: MetricTabState, route: CoveredRoute): MetricTabState {
  const capability = routeCapabilities[route]
  const grains = grainsFor(route)
  const today = todayUtc().toString()
  const closedDay = route === "users" || route === "stickiness" || route === "lifecycle"
  const to = closedDay && state.to > today ? today : state.to
  const timeGrain =
    state.timeGrain &&
    (isWholeRange(state.timeGrain)
      ? acceptsWholeRange({ route })
      : grains.includes(state.timeGrain))
      ? state.timeGrain
      : grains.length === 0
        ? undefined
        : "day"
  const base = {
    route,
    from: state.from,
    to,
    filters: filtersFor(route, state.filters),
    ...(timeGrain ? { timeGrain } : {}),
    ...(capability.defaultGroupBy ? { groupBy: [capability.defaultGroupBy] } : {}),
  }
  return base as MetricTabState
}

function CustomFields({
  state,
  onChange,
}: {
  state: Extract<MetricTabState, { route: "custom" }>
  onChange: (state: MetricTabState) => void
}) {
  const { active } = useConnection()
  const { data } = useQuery(definitionsQuery(active.id, { first: 100 }))
  const { open } = useRightSheet()
  const saved = data?.edges.map((edge) => edge.node.definition.name) ?? []
  const savedId = data?.edges.find((edge) => edge.node.definition.name === state.metric)?.node.id
  const adHoc = state.metric === undefined
  return (
    <div className="flex flex-col gap-2" data-testid="custom-fields">
      <SimpleSelect
        label="Saved metric"
        value={state.metric ?? "__adhoc__"}
        options={[
          { id: "__adhoc__", label: "Ad hoc" },
          ...saved.map((name) => ({ id: name, label: name })),
        ]}
        onChange={(id) =>
          onChange(
            id === "__adhoc__"
              ? { route: "custom", from: state.from, to: state.to, filters: state.filters }
              : {
                  route: "custom",
                  from: state.from,
                  to: state.to,
                  filters: state.filters,
                  metric: id,
                },
          )
        }
      />
      {savedId && hasSheetKind("definition") ? (
        <Button
          size="xs"
          variant="ghost"
          className="self-start"
          onPress={() => open({ kind: "definition", ref: savedId })}
        >
          About this metric
        </Button>
      ) : null}
      {adHoc ? (
        <>
          <EventPicker
            label="Events"
            multiple
            allowCustom
            value={state.events ?? []}
            onChange={(events) => onChange({ ...state, events })}
          />
          <SimpleSelect
            label="Aggregation"
            value={state.aggregation ?? null}
            placeholder="Choose an aggregation"
            options={(
              ["count", "unique_count", "sum", "average", "percentile", "ratio"] as const
            ).map((id) => ({
              id,
              label: id.replace("_", " "),
            }))}
            onChange={(id) => {
              const aggregation = id as NonNullable<typeof state.aggregation>
              // A percentile always carries a quantile, so the URL never holds one without it.
              const { quantile, ...rest } = state
              onChange(
                aggregation === "percentile"
                  ? { ...rest, aggregation, quantile: quantile ?? 0.75 }
                  : { ...rest, aggregation },
              )
            }}
          />
          {state.aggregation === "sum" ||
          state.aggregation === "average" ||
          state.aggregation === "percentile" ? (
            <div className="flex flex-col gap-1">
              <Label className="text-xs" htmlFor="custom-property">
                Property
              </Label>
              <Input
                id="custom-property"
                className="h-8 text-xs"
                value={state.property ?? ""}
                onChange={(event) => onChange({ ...state, property: event.target.value })}
              />
            </div>
          ) : null}
          {state.aggregation === "percentile" ? (
            <SimpleSelect
              label="Quantile"
              testId="custom-quantile"
              value={state.quantile === undefined ? null : String(state.quantile)}
              placeholder="Choose a quantile"
              options={quantileOptions(state.quantile)}
              onChange={(id) => onChange({ ...state, quantile: Number(id) })}
            />
          ) : null}
          {state.aggregation === "ratio" ? (
            <EventPicker
              label="Denominator events"
              multiple
              allowCustom
              value={state.denominatorEvents ?? []}
              onChange={(denominatorEvents) => onChange({ ...state, denominatorEvents })}
            />
          ) : null}
        </>
      ) : null}
    </div>
  )
}

/** The presets, plus a quantile from a URL that is not one, so it stays selected. */
function quantileOptions(current: number | undefined) {
  const quantiles =
    current === undefined || QUANTILE_PRESETS.includes(current)
      ? QUANTILE_PRESETS
      : [...QUANTILE_PRESETS, current].toSorted((left, right) => left - right)
  return quantiles.map((quantile) => ({ id: String(quantile), label: percentileLabel(quantile) }))
}

export function RouteOptions({
  state,
  onChange,
}: {
  state: MetricTabState
  onChange: (state: MetricTabState) => void
}) {
  if (!isCoveredRoute(state.route)) return null
  const values = state as unknown as Record<string, unknown>
  return (
    <>
      {routeCapabilities[state.route].options.map((option) => {
        const set = (value: unknown) => {
          const next = { ...values, [option.name]: value }
          // Conversion events belong to the conversion measures alone.
          if (option.name === "measure" && !isConversionMeasure(String(value))) {
            delete next.conversionEvents
          }
          // Rolling windows are day grain only.
          if (option.name === "window" && value !== "calendar") next.timeGrain = "day"
          onChange(next as MetricTabState)
        }
        return option.values ? (
          <div key={option.name} className="flex flex-col gap-1">
            <span className="text-xs font-medium">{option.label}</span>
            <SimpleSelect
              label={option.label}
              value={String(values[option.name] ?? option.values[0]?.id)}
              options={option.values}
              onChange={set}
            />
          </div>
        ) : (
          <Switch
            key={option.name}
            size="sm"
            className="text-xs"
            isSelected={values[option.name] === true}
            onChange={set}
          >
            {option.label}
          </Switch>
        )
      })}
      {state.route === "acquisition" && isConversionMeasure(state.measure) ? (
        <EventPicker
          label="Conversion events"
          multiple
          allowCustom
          value={state.conversionEvents ?? []}
          onChange={(conversionEvents) => onChange({ ...state, conversionEvents })}
        />
      ) : null}
    </>
  )
}

const NO_COMPOSITION = "__none__"

/** Draw this query for several cohorts or beside another metric. Hidden while nothing is registered. */
function CompareSection({
  state,
  query,
  onChange,
}: {
  state: MetricTabState
  query: MetricQuery
  onChange: (state: MetricTabState) => void
}) {
  const compositions = registeredCompositions()
  // A mode is chosen before its control has anything to put in the URL.
  const [chosen, setChosen] = useState<CompositionBy | null>(null)
  if (compositions.length === 0) return null
  const by = activeComposition(state) ?? chosen
  const active = compositions.find((composition) => composition.by === by)
  const Control = active?.definition.Control as
    | React.ComponentType<{
        state: MetricTabState
        query: MetricQuery
        onChange: (state: MetricTabState) => void
      }>
    | undefined
  return (
    <div className="flex flex-col gap-1" data-testid="compare-section">
      <span className="text-xs font-medium">Compare</span>
      <SimpleSelect
        label="Compare"
        value={by ?? NO_COMPOSITION}
        options={[
          { id: NO_COMPOSITION, label: "Nothing" },
          ...compositions.map((composition) => ({
            id: composition.by,
            label: composition.definition.label,
          })),
        ]}
        onChange={(id) => {
          setChosen(id === NO_COMPOSITION ? null : (id as CompositionBy))
          if (state.compose && state.compose.by !== id) {
            const { compose: _dropped, ...rest } = state
            onChange(rest as MetricTabState)
          }
        }}
      />
      {Control ? <Control state={state} query={query} onChange={onChange} /> : null}
    </div>
  )
}

/** The right sidebar of a metric tab: every change replaces the tab's state. */
export function QueryPanel({
  state,
  query,
  onChange,
  problems,
  onRun,
  isFetching,
}: {
  state: MetricTabState
  query: MetricQuery
  onChange: (state: MetricTabState) => void
  problems: readonly { field: string; message: string }[]
  onRun: () => void
  isFetching: boolean
}) {
  const route = isCoveredRoute(state.route) ? state.route : "events"
  const capability = routeCapabilities[route]
  const selectedEvents = useMemo(
    () => selectedEventsOf(state, capability.impliedEvents),
    [state, capability.impliedEvents],
  )
  const [first, second] = state.groupBy ?? []
  const setGroupBy = (next: readonly (string | null | undefined)[]) => {
    const groupBy = next.filter((dimension): dimension is string => Boolean(dimension))
    const { groupBy: _previous, ...rest } = state
    onChange((groupBy.length > 0 ? { ...rest, groupBy } : rest) as MetricTabState)
  }
  const window = state.route === "users" ? state.window : undefined
  const canGroup = grainsFor(state.route).length >= 0
  return (
    <div className="flex flex-col gap-4" data-testid="query-panel">
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium">Metric</span>
        <SimpleSelect
          label="Metric"
          value={state.route}
          options={COVERED_ROUTES.map((id) => ({ id, label: routeCapabilities[id].label }))}
          onChange={(id) => onChange(stateForRoute(state, id as CoveredRoute))}
        />
        <p className="text-xs text-muted-foreground">{capability.description}</p>
      </div>
      <DateRangeControl
        route={state.route}
        window={window}
        wholeRange={acceptsWholeRange(state)}
        value={{ from: state.from, to: state.to, timeGrain: state.timeGrain }}
        onChange={({ from, to, timeGrain }) =>
          onChange({
            ...state,
            from,
            to,
            ...(timeGrain ? { timeGrain } : {}),
          } as MetricTabState)
        }
      />
      {state.route === "custom" ? <CustomFields state={state} onChange={onChange} /> : null}
      {canGroup ? (
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium">Group by</span>
          <DimensionPicker
            label="Group by"
            allowNone
            value={first ?? NO_DIMENSION}
            selectedEvents={selectedEvents}
            allowedNamespaces={capability.namespaces}
            onChange={(dimension) => setGroupBy([dimension, dimension ? second : undefined])}
          />
          {first ? (
            <DimensionPicker
              label="Then by"
              allowNone
              value={second ?? NO_DIMENSION}
              selectedEvents={selectedEvents}
              allowedNamespaces={capability.namespaces}
              exclude={[first]}
              onChange={(dimension) => setGroupBy([first, dimension])}
            />
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <span className="text-xs font-medium">Filters</span>
        <FilterEditor
          value={state.filters}
          selectedEvents={selectedEvents}
          allowedNamespaces={capability.namespaces}
          allowUserId={acceptsUserFilter(state.route)}
          onChange={(filters: FilterGroup[]) => onChange({ ...state, filters } as MetricTabState)}
        />
      </div>
      <RouteOptions state={state} onChange={onChange} />
      <CompareSection state={state} query={query} onChange={onChange} />
      {problems.length > 0 ? (
        <ul className="flex flex-col gap-1" data-testid="query-problems">
          {problems.map((problem) => (
            <li
              key={`${problem.field}:${problem.message}`}
              role="alert"
              className="text-xs text-destructive"
            >
              {problem.message}
            </li>
          ))}
        </ul>
      ) : null}
      <Button size="sm" isDisabled={problems.length > 0 || isFetching} onPress={onRun}>
        {isFetching ? "Running…" : "Run"}
      </Button>
    </div>
  )
}
