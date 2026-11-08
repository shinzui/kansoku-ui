import {
  acceptsWholeRange,
  fromSearch,
  isWholeRange,
  type MetricQuery,
  metricQuerySearchSchema,
  type MetricRoute,
  reductionOf,
  toSearch,
} from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import { XIcon } from "lucide-react"
import { useState } from "react"

import {
  type Compose,
  metricVariantSchema,
  type MetricVariant,
  registerComposition,
} from "./composition"
import { RouteOptions } from "./query-panel"
import {
  COVERED_ROUTES,
  type CoveredRoute,
  grainsFor,
  isCoveredRoute,
  routeCapabilities,
  valueKindFor,
} from "./routes"
import type { MetricTabState } from "./search"
import { SimpleSelect } from "./simple-select"

const MAX_ADDED = 2

/** Their answers hold several series per bucket, have no buckets, or need fields of their own. */
const NOT_ADDABLE: ReadonlySet<string> = new Set([
  "stickiness",
  "lifecycle",
  "conversion",
  "custom",
])

function measureOf(variant: { route: string; measure?: unknown }): string | undefined {
  return (variant.route === "sessions" || variant.route === "acquisition") &&
    typeof variant.measure === "string"
    ? variant.measure
    : undefined
}

function optionLabel(route: CoveredRoute, name: string, id: unknown): string | undefined {
  const option = routeCapabilities[route].options.find((candidate) => candidate.name === name)
  // A route's first value is kansoku's default, which needs no saying.
  if (typeof id !== "string" || option?.values?.[0]?.id === id) return undefined
  return option?.values?.find((value) => value.id === id)?.label
}

/** A part's name: "Bounce rate" rather than "Sessions, measure bounce_rate". */
export function labelOfVariant(variant: Record<string, unknown> & { route: string }): string {
  if (!isCoveredRoute(variant.route)) return variant.route
  const route = variant.route
  const name = routeCapabilities[route].label
  const measure = optionLabel(route, "measure", variant.measure)
  const window = optionLabel(route, "window", variant.window)
  const aggregate = optionLabel(route, "aggregate", variant.aggregate)
  const base = measure ?? name
  const details = [
    window,
    aggregate,
    variant.includeBots === true ? "with bots" : undefined,
    Array.isArray(variant.containsEvent) && variant.containsEvent.length > 0
      ? `containing ${variant.containsEvent.join(" or ")}`
      : undefined,
  ].filter(Boolean)
  return details.length > 0 ? `${base} (${details.join(", ")})` : base
}

function variantOfState(state: Record<string, unknown>): MetricVariant {
  return metricVariantSchema.parse(state) as MetricVariant
}

const sameVariant = (left: object, right: object) =>
  JSON.stringify(Object.entries(left).toSorted()) ===
  JSON.stringify(Object.entries(right).toSorted())

/** The tab's range, grain, grouping, and filters, with another route and its options. */
export function variantQuery(query: MetricQuery, variant: MetricVariant): MetricQuery {
  const { from, to, timeGrain, groupBy, filters } = toSearch(query)
  return fromSearch(
    metricQuerySearchSchema.parse({
      ...variant,
      from,
      to,
      filters,
      ...(timeGrain ? { timeGrain } : {}),
      ...(groupBy ? { groupBy } : {}),
    }),
  )
}

function partOf(
  id: string,
  query: MetricQuery,
  variant: Record<string, unknown> & { route: string },
) {
  const route: CoveredRoute = isCoveredRoute(variant.route) ? variant.route : "events"
  return {
    id,
    label: labelOfVariant(variant),
    query,
    valueKind: valueKindFor(route, measureOf(variant)),
    reduction: reductionOf(query),
  }
}

export function resolveMetricParts({ compose, query }: { compose: Compose; query: MetricQuery }) {
  if (compose.by !== "metrics") return []
  const base = variantOfState(toSearch(query) as unknown as Record<string, unknown>)
  return [
    partOf("base", query, base),
    ...compose.metrics.map((variant, index) =>
      partOf(`metric-${index}`, variantQuery(query, variant as MetricVariant), variant),
    ),
  ]
}

/** Why a tab's own metric cannot have another beside it, if so. */
export function whyNoComposition(state: MetricTabState): string | null {
  if (state.route === "stickiness" || state.route === "lifecycle") {
    return "This metric already holds several series per day, so it cannot take another beside it."
  }
  if (grainsFor(state.route as MetricRoute).length === 0) {
    return "This metric has no time buckets to line another up against."
  }
  return null
}

/** Why a variant cannot be added to this tab, if so; refused here rather than by kansoku. */
export function whyNotVariant(
  state: MetricTabState,
  variant: MetricVariant,
  others: readonly MetricVariant[],
): string | null {
  const grain = state.timeGrain ?? "day"
  const label = labelOfVariant(variant)
  if (isWholeRange(grain)) {
    if (!acceptsWholeRange(variant)) return `${label} cannot total the whole range.`
  } else if (!grainsFor(variant.route, variant.window).includes(grain)) {
    return `${label} cannot be drawn at the ${grain} grain.`
  }
  const base = variantOfState(state as unknown as Record<string, unknown>)
  if (sameVariant(variant, base) || others.some((other) => sameVariant(variant, other))) {
    return `${label} is already on this chart.`
  }
  return null
}

/**
 * A route's plain form, or else its first option value that differs from what is on the chart: on a
 * Sessions tab, choosing Sessions means the bounce rate, not a refusal before it can be picked.
 */
export function firstDistinctVariant(
  state: MetricTabState,
  route: CoveredRoute,
  others: readonly MetricVariant[],
): MetricVariant {
  const plain = { route } as MetricVariant
  const candidates = routeCapabilities[route].options.flatMap((option) =>
    (option.values ?? [])
      .slice(1)
      .map((value) => ({ route, [option.name]: value.id }) as MetricVariant),
  )
  return (
    [plain, ...candidates].find((variant) => whyNotVariant(state, variant, others) === null) ??
    plain
  )
}

function routesFor(state: MetricTabState): CoveredRoute[] {
  const grain = state.timeGrain ?? "day"
  return COVERED_ROUTES.filter(
    (route) =>
      !NOT_ADDABLE.has(route) &&
      (isWholeRange(grain) ? acceptsWholeRange({ route }) : grainsFor(route).includes(grain)),
  )
}

function withMetrics(state: MetricTabState, metrics: readonly MetricVariant[]): MetricTabState {
  const { compose: _previous, ...rest } = state
  return (
    metrics.length === 0 ? rest : { ...rest, compose: { by: "metrics", metrics: [...metrics] } }
  ) as MetricTabState
}

/** Adds up to two metrics, each a panel over the tab's own range, grain, grouping, and filters. */
function MetricCompareControl({
  state,
  onChange,
}: {
  state: MetricTabState
  query: MetricQuery
  onChange: (state: MetricTabState) => void
}) {
  const [refusal, setRefusal] = useState<string | null>(null)
  const blocked = whyNoComposition(state)
  if (blocked) {
    return (
      <p className="text-xs text-muted-foreground" data-testid="metric-compare-blocked">
        {blocked}
      </p>
    )
  }
  const added = (state.compose?.by === "metrics" ? state.compose.metrics : []) as MetricVariant[]
  const routes = routesFor(state)
  /** Applies a change only when the result could be drawn, and says why when it could not. */
  const attempt = (index: number, variant: MetricVariant) => {
    const others = added.filter((_, position) => position !== index)
    const problem = whyNotVariant(state, variant, others)
    setRefusal(problem)
    if (problem) return
    onChange(
      withMetrics(
        state,
        added.map((one, position) => (position === index ? variant : one)),
      ),
    )
  }
  const add = () => {
    const candidate = routes
      .map((route) => firstDistinctVariant(state, route, added))
      .find((variant) => whyNotVariant(state, variant, added) === null)
    if (!candidate) {
      setRefusal("Every metric this tab can add is already on this chart.")
      return
    }
    setRefusal(null)
    onChange(withMetrics(state, [...added, candidate]))
  }
  return (
    <div className="flex flex-col gap-2" data-testid="metric-compare">
      {added.map((variant, index) => (
        <div
          key={index}
          className="flex flex-col gap-1 rounded border p-2"
          data-testid="added-metric"
        >
          <div className="flex items-center gap-1">
            <SimpleSelect
              className="min-w-0 flex-1"
              label={`Added metric ${index + 1}`}
              value={variant.route}
              options={routes.map((id) => ({ id, label: routeCapabilities[id].label }))}
              onChange={(id) =>
                attempt(
                  index,
                  firstDistinctVariant(
                    state,
                    id as CoveredRoute,
                    added.filter((_, position) => position !== index),
                  ),
                )
              }
            />
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={`Remove ${labelOfVariant(variant)}`}
              onPress={() => {
                setRefusal(null)
                onChange(
                  withMetrics(
                    state,
                    added.filter((_, position) => position !== index),
                  ),
                )
              }}
            >
              <XIcon />
            </Button>
          </div>
          <RouteOptions
            state={variant as unknown as MetricTabState}
            onChange={(next) =>
              attempt(index, variantOfState(next as unknown as Record<string, unknown>))
            }
          />
        </div>
      ))}
      {refusal ? (
        <p role="alert" className="text-xs text-destructive" data-testid="metric-refused">
          {refusal}
        </p>
      ) : null}
      <Button
        size="xs"
        variant="outline"
        className="self-start"
        isDisabled={added.length >= MAX_ADDED}
        onPress={add}
      >
        Add metric
      </Button>
      <p className="text-xs text-muted-foreground">
        Each is a panel over this tab's range, grain, grouping, and filters.
      </p>
    </div>
  )
}

registerComposition("metrics", {
  label: "Metrics",
  resolve: ({ compose, query }) => resolveMetricParts({ compose, query }),
  Control: MetricCompareControl as never,
})
