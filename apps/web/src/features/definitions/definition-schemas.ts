import {
  type CustomDefinition,
  type FilterGroup,
  filterGroupToGrammar,
  isRatioDefinition,
  type MetricDefinition,
  parseFilterGrammar,
  percentileLabel,
  type QueryGrain,
  type SavedMetric,
} from "@kansoku-ui/api"
import { z } from "zod"

export type SimpleAggregation = "count" | "unique_count" | "sum" | "average" | "percentile"

/** The quantile a new percentile starts with: kansoku has no default, the form does. */
export const DEFAULT_QUANTILE = 0.75

export interface ComponentValue {
  eventNames: string[]
  aggregation: SimpleAggregation
  aggregationProperty: string
  /** Only a percentile sends it; kept while another aggregation is chosen, so switching back keeps it. */
  quantile: number
  filters: FilterGroup[]
}

export interface DefinitionFormValue extends ComponentValue {
  kind: "simple" | "ratio"
  name: string
  description: string
  groupBy: string[]
  timeGrain: QueryGrain | ""
  numerator: ComponentValue
  denominator: ComponentValue
}

export const emptyComponent = (): ComponentValue => ({
  eventNames: [],
  aggregation: "count",
  aggregationProperty: "",
  quantile: DEFAULT_QUANTILE,
  filters: [],
})

export const emptyDefinition = (): DefinitionFormValue => ({
  kind: "simple",
  name: "",
  description: "",
  ...emptyComponent(),
  groupBy: [],
  timeGrain: "",
  numerator: emptyComponent(),
  denominator: emptyComponent(),
})

const needsProperty = (aggregation: string) =>
  aggregation === "sum" || aggregation === "average" || aggregation === "percentile"

function checkComponent(
  value: ComponentValue,
  path: readonly string[],
  context: z.RefinementCtx,
  side: "simple" | "ratio" = "simple",
) {
  if (value.eventNames.length === 0) {
    context.addIssue({
      code: "custom",
      path: [...path, "eventNames"],
      message: "Choose at least one event.",
    })
  }
  if (value.eventNames.length > 100) {
    context.addIssue({
      code: "custom",
      path: [...path, "eventNames"],
      message: "A definition has at most 100 events.",
    })
  }
  if (needsProperty(value.aggregation) && value.aggregationProperty.trim().length === 0) {
    context.addIssue({
      code: "custom",
      path: [...path, "aggregationProperty"],
      message: `${value.aggregation} needs a numeric property.`,
    })
  }
  if (value.aggregation === "percentile") {
    if (side === "ratio") {
      context.addIssue({
        code: "custom",
        path: [...path, "aggregation"],
        message: "A ratio's sides cannot be percentiles.",
      })
    }
    if (!(Number.isFinite(value.quantile) && value.quantile > 0 && value.quantile < 1)) {
      context.addIssue({
        code: "custom",
        path: [...path, "quantile"],
        message: "Choose a quantile between 0 and 1, for example 0.75 for p75.",
      })
    }
  }
}

export const definitionFormSchema = z
  .looseObject({
    name: z
      .string()
      .min(1, "A definition needs a name.")
      .max(200, "A name has at most 200 characters."),
  })
  .superRefine((raw, context) => {
    const value = raw as unknown as DefinitionFormValue
    if (value.kind === "ratio") {
      checkComponent(value.numerator, ["numerator"], context, "ratio")
      checkComponent(value.denominator, ["denominator"], context, "ratio")
    } else {
      checkComponent(value, [], context)
    }
  })

function componentToWire(value: ComponentValue, name: string): MetricDefinition {
  return {
    name,
    eventNames: value.eventNames,
    aggregation: value.aggregation,
    ...(needsProperty(value.aggregation) ? { aggregationProperty: value.aggregationProperty } : {}),
    ...(value.aggregation === "percentile" ? { quantile: value.quantile } : {}),
    filters: value.filters.map(filterGroupToGrammar),
    groupBy: [],
    timeGrain: null,
  }
}

/** The form's value as kansoku's definition; filters become the grammar strings it stores. */
export function toWireDefinition(value: DefinitionFormValue): CustomDefinition {
  const description = value.description.trim()
  if (value.kind === "ratio") {
    return {
      name: value.name,
      ...(description ? { description } : {}),
      numerator: componentToWire(value.numerator, `${value.name} numerator`),
      denominator: componentToWire(value.denominator, `${value.name} denominator`),
    }
  }
  return {
    ...componentToWire(value, value.name),
    ...(description ? { description } : {}),
    groupBy: value.groupBy,
    ...(value.timeGrain ? { timeGrain: value.timeGrain } : { timeGrain: null }),
  }
}

function componentFromWire(definition: MetricDefinition): ComponentValue {
  return {
    eventNames: definition.eventNames,
    aggregation:
      definition.aggregation === "ratio" ? "count" : (definition.aggregation as SimpleAggregation),
    aggregationProperty: definition.aggregationProperty ?? "",
    quantile: definition.quantile ?? DEFAULT_QUANTILE,
    filters: definition.filters.map(parseFilterGrammar),
  }
}

export function fromWireDefinition(definition: CustomDefinition): DefinitionFormValue {
  if (isRatioDefinition(definition)) {
    return {
      ...emptyDefinition(),
      kind: "ratio",
      name: definition.name,
      description: definition.description ?? "",
      numerator: componentFromWire(definition.numerator),
      denominator: componentFromWire(definition.denominator),
    }
  }
  return {
    ...emptyDefinition(),
    kind: "simple",
    name: definition.name,
    description: definition.description ?? "",
    ...componentFromWire(definition),
    groupBy: definition.groupBy,
    timeGrain: definition.timeGrain ?? "",
  }
}

function describeComponent(definition: MetricDefinition): string {
  if (definition.aggregation === "percentile" && definition.quantile != null) {
    const property = definition.aggregationProperty ?? "a property"
    return `${percentileLabel(definition.quantile)} of ${property} over ${definition.eventNames.join(", ")}`
  }
  const of = definition.aggregationProperty ? ` of ${definition.aggregationProperty}` : ""
  return `${definition.aggregation}${of} over ${definition.eventNames.join(", ")}`
}

/** "sum of amount over payment_completed by prop:plan, daily". */
export function describeDefinition(saved: Pick<SavedMetric, "definition">): string {
  const { definition } = saved
  if (isRatioDefinition(definition)) {
    const part = (side: MetricDefinition) =>
      `${side.aggregation} of ${side.aggregationProperty ?? side.eventNames.join(", ")}`
    return `${part(definition.numerator)} ÷ ${part(definition.denominator)}`
  }
  const by = definition.groupBy.length > 0 ? ` by ${definition.groupBy.join(", ")}` : ""
  const grain =
    definition.timeGrain === "day"
      ? ", daily"
      : definition.timeGrain === "none"
        ? ", over the whole range"
        : definition.timeGrain
          ? `, by ${definition.timeGrain}`
          : ""
  return `${describeComponent(definition)}${by}${grain}`
}
