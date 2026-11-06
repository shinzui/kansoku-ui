import { bucketGrain } from "@kansoku-ui/api"

import { badRequest } from "../problems"
import { enumParam, type ParsedQuery } from "../query"
import { between } from "../seed"
import { funnelPoints } from "./funnel"
import {
  type Answer,
  assertWithinPoints,
  bucketsOf,
  type Group,
  groupsOf,
  type Point,
  round4,
  seriesPoints,
} from "./shared"

const VARIANTS = ["control", "treatment"]
const EXPERIMENTS = ["checkout_copy", "pricing_page"]

function required(query: ParsedQuery, name: string): string {
  const value = query.params.get(name)
  if (value === null || value.length === 0) {
    throw badRequest("invalid_query_parameter", `${name} is required`)
  }
  return value
}

function exposures(query: ParsedQuery, selected: readonly string[]): Answer {
  const dimensions = groupsOf(query)
  const groups: Group[] = selected.flatMap((experiment) =>
    VARIANTS.flatMap((variant) => dimensions.map((group) => ({ ...group, experiment, variant }))),
  )
  const points = seriesPoints(
    query,
    { level: between(200, 900, query.seed, "exposures") * query.cohortScale, salt: "exposures" },
    groups,
  )
  return { metric: "experiment_exposures", points }
}

function diagnostics(query: ParsedQuery, selected: readonly string[]): Answer {
  // Experiments do not take the whole range; parseQuery has already refused it.
  const grain = query.params.get("timeGrain") === null ? undefined : bucketGrain(query.timeGrain)
  const buckets: (string | null)[] = grain ? bucketsOf(query.from, query.to, grain) : [null]
  assertWithinPoints(buckets.length * selected.length * (2 + VARIANTS.length * 2))
  const points: Point[] = []
  for (const [bucketIndex, bucket] of buckets.entries()) {
    for (const [experimentIndex, experiment] of selected.entries()) {
      const salt = [bucketIndex, experimentIndex] as const
      const exposed = Math.round(
        between(200, 900, query.seed, "exposed", ...salt) * query.cohortScale,
      )
      const share = between(0.4, 0.6, query.seed, "assignment", ...salt)
      const measure = (name: string, variant: string | null, value: number): Point => ({
        bucket,
        group: { experiment, measure: name, variant },
        value,
      })
      points.push(
        measure("exposed_users", null, exposed),
        measure(
          "multiple_exposure",
          null,
          Math.round(exposed * between(0, 0.05, query.seed, "multiple", ...salt)),
        ),
      )
      for (const [variantIndex, variant] of VARIANTS.entries()) {
        const variantShare = variantIndex === 0 ? share : 1 - share
        points.push(
          measure("assigned_users", variant, Math.round(exposed * variantShare)),
          measure("variant_share", variant, round4(variantShare)),
        )
      }
    }
  }
  return { metric: "experiment_diagnostics", points }
}

export function experiments(query: ParsedQuery): Answer {
  const experiment = query.params.get("experiment")
  const measure = enumParam(query, "measure", ["exposures", "diagnostics"], "exposures")
  const selected = experiment ? [experiment] : EXPERIMENTS
  return measure === "exposures" ? exposures(query, selected) : diagnostics(query, selected)
}

export function experimentsConversion(query: ParsedQuery): Answer {
  required(query, "experiment")
  required(query, "event")
  const groups = groupsOf(query)
  assertWithinPoints(groups.length * VARIANTS.length * 3)
  const points: Point[] = []
  for (const [groupIndex, group] of groups.entries()) {
    for (const [variantIndex, variant] of VARIANTS.entries()) {
      const salt = [groupIndex, variantIndex] as const
      const exposed = Math.round(
        between(200, 900, query.seed, "exposed", ...salt) * query.cohortScale,
      )
      const converted = Math.round(exposed * between(0.05, 0.3, query.seed, "converted", ...salt))
      const row = (measure: string, value: number): Point => ({
        bucket: null,
        group: { ...group, measure, variant },
        value,
      })
      points.push(
        row("exposed", exposed),
        row("converted", converted),
        row("conversion_rate", round4(converted / exposed)),
      )
    }
  }
  return { metric: "experiment_conversion", points }
}

export function experimentsFunnel(query: ParsedQuery): Answer {
  required(query, "experiment")
  const points = VARIANTS.flatMap((variant) =>
    funnelPoints(query, { extraGroup: { variant }, salt: `funnel:${variant}` }),
  )
  return { metric: "experiment_funnel", points }
}
