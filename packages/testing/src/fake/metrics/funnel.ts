import { MAX_FUNNEL_EXCLUSIONS, MAX_FUNNEL_STEPS, MAX_FUNNEL_WINDOW_SECONDS } from "@kansoku-ui/api"

import { badRequest } from "../problems"
import { enumParam, type ParsedQuery } from "../query"
import { between } from "../seed"
import { type Answer, assertWithinPoints, type Group, groupsOf, type Point } from "./shared"

export function stepsOf(query: ParsedQuery): string[] {
  const text = query.params.get("steps")
  if (text === null) throw badRequest("invalid_query_parameter", "steps is required")
  const steps = text.split(",")
  if (steps.some((step) => step.trim().length === 0)) {
    throw badRequest("invalid_query_parameter", "funnel steps cannot be blank")
  }
  if (steps.length > MAX_FUNNEL_STEPS) {
    throw badRequest("too_many_funnel_steps", `a funnel has at most ${MAX_FUNNEL_STEPS} steps`)
  }
  return steps
}

/** A prop grouping's missing values use `other` in funnels, kansoku's attribution rule. */
function funnelGroups(query: ParsedQuery): Group[] {
  return groupsOf(query).map((group) =>
    Object.fromEntries(
      Object.entries(group).map(([key, value]) => [
        key,
        key.startsWith("prop:") && (value === null || value === "") ? "other" : value,
      ]),
    ),
  )
}

export interface FunnelShape {
  extraGroup?: Group
  salt?: string
}

/** Cumulative reach per step, or nearest-rank timings, per group; shared with experiment funnels. */
export function funnelPoints(query: ParsedQuery, shape: FunnelShape = {}): Point[] {
  const steps = stepsOf(query)
  const windowText = query.params.get("window")
  if (windowText !== null) {
    const seconds = Number(windowText)
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_FUNNEL_WINDOW_SECONDS) {
      throw badRequest(
        "invalid_query_parameter",
        `window is 1..${MAX_FUNNEL_WINDOW_SECONDS} seconds`,
      )
    }
  }
  const mode = enumParam(query, "mode", ["sequential", "strict", "any_order"], "sequential")
  const counting = enumParam(query, "counting", ["uniques", "totals"], "uniques")
  const measure = enumParam(query, "measure", ["count", "time_to_convert"], "count")
  enumParam(query, "aggregate", ["users", "organizations"], "users")
  const exclude = query.params.getAll("exclude")
  if (new Set(exclude).size > MAX_FUNNEL_EXCLUSIONS || exclude.some((n) => steps.includes(n))) {
    throw badRequest("invalid_query_parameter", "exclusions are bounded and cannot be steps")
  }
  if (
    mode === "strict" &&
    query.filters.some((filter) =>
      filter.terms.some(
        (term) => !term.dimension.startsWith("user:") && term.dimension !== "cohort",
      ),
    )
  ) {
    throw badRequest("invalid_filter", "strict funnels reject event filters")
  }

  const groups = funnelGroups(query)
  const salt = shape.salt ?? "funnel"
  assertWithinPoints(groups.length * (steps.length * 2 + 1))
  const points: Point[] = []
  for (const [groupIndex, group] of groups.entries()) {
    const shared = { ...group, ...shape.extraGroup }
    const entries = Math.round(
      between(400, 2000, query.seed, salt, "entries", groupIndex) * query.cohortScale,
    )
    let reach = Math.round(entries * between(0.7, 0.95, query.seed, salt, "first", groupIndex))
    if (measure === "count") {
      for (const [index, step] of steps.entries()) {
        points.push({
          bucket: null,
          group: { ...shared, step, index: String(index + 1), measure: "count" },
          value: reach,
        })
        reach = Math.round(reach * between(0.4, 0.65, query.seed, salt, "drop", groupIndex, index))
      }
    } else {
      for (const [index, step] of steps.entries()) {
        if (index === 0) continue
        const p50 = Math.round(between(30, 600, query.seed, salt, "p50", groupIndex, index))
        const p90 = Math.round(p50 * between(2, 5, query.seed, salt, "p90", groupIndex, index))
        const rung = { ...shared, step, index: String(index + 1) }
        points.push(
          { bucket: null, group: { ...rung, measure: "p50_seconds" }, value: p50 },
          { bucket: null, group: { ...rung, measure: "p90_seconds" }, value: p90 },
        )
      }
    }
    if (counting === "totals") {
      points.push({
        bucket: null,
        group: { ...shared, step: null, index: null, measure: "entries" },
        value: entries,
      })
    }
  }
  return points
}

export function funnel(query: ParsedQuery): Answer {
  return { metric: "funnel", points: funnelPoints(query) }
}
