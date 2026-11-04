import {
  type Cohort,
  type CohortDefinition,
  type FilterGroup,
  filterGroupFromJson,
  filterGroupToJson,
} from "@kansoku-ui/api"
import { z } from "zod"

export interface ConditionValue {
  mode: "did" | "didNot"
  event: string
  withinDays: number
  atLeast: number | null
  atMost: number | null
  filters: FilterGroup[]
}

export interface CohortFormValue {
  name: string
  kind: "behavioural" | "static"
  conditions: ConditionValue[]
  traits: FilterGroup[]
}

export const MAX_CONDITIONS = 4

export const emptyCondition = (): ConditionValue => ({
  mode: "did",
  event: "",
  withinDays: 30,
  atLeast: null,
  atMost: null,
  filters: [],
})

const bound = z.number().int().min(0, "Occurrence bounds are nonnegative.").nullable()

const conditionSchema = z
  .object({
    mode: z.enum(["did", "didNot"]),
    event: z.string().min(1, "Choose an event."),
    withinDays: z
      .number({ error: "Enter a number of days." })
      .int()
      .min(1, "Within days is 1 to 365.")
      .max(365, "Within days is 1 to 365."),
    atLeast: bound,
    atMost: bound,
    filters: z.array(z.any()),
  })
  .refine(({ atLeast, atMost }) => atLeast === null || atMost === null || atLeast <= atMost, {
    message: "At least cannot exceed at most.",
    path: ["atMost"],
  })

/** The form's rules, mirroring what kansoku accepts; its own answer is still rendered verbatim. */
export const cohortFormSchema = z
  .object({
    name: z
      .string()
      .min(1, "A cohort needs a name.")
      .max(200, "A name has at most 200 characters."),
    kind: z.enum(["behavioural", "static"]),
    conditions: z.array(conditionSchema).max(MAX_CONDITIONS),
    traits: z.array(z.any()),
  })
  .superRefine((value, context) => {
    if (
      value.kind === "behavioural" &&
      value.conditions.length === 0 &&
      value.traits.length === 0
    ) {
      context.addIssue({
        code: "custom",
        path: ["conditions"],
        message: "A behavioural cohort needs a condition or a trait.",
      })
    }
  })

/** The form's value as kansoku's definition; a static cohort is a name and a kind. */
export function toWireDefinition(value: CohortFormValue): CohortDefinition {
  if (value.kind === "static") return { name: value.name, kind: "static" }
  return {
    name: value.name,
    kind: "behavioural",
    ...(value.conditions.length > 0
      ? {
          conditions: value.conditions.map((condition) => ({
            [condition.mode]: condition.event,
            withinDays: condition.withinDays,
            ...(condition.atLeast === null ? {} : { atLeast: condition.atLeast }),
            ...(condition.atMost === null ? {} : { atMost: condition.atMost }),
            ...(condition.filters.length > 0
              ? { filters: condition.filters.map(filterGroupToJson) }
              : {}),
          })),
        }
      : {}),
    ...(value.traits.length > 0 ? { traits: value.traits.map(filterGroupToJson) } : {}),
  }
}

export function fromWireDefinition(definition: CohortDefinition): CohortFormValue {
  return {
    name: definition.name,
    kind: definition.kind,
    conditions: (definition.conditions ?? []).map((condition) => ({
      mode: condition.didNot ? "didNot" : "did",
      event: condition.didNot ?? condition.did ?? "",
      withinDays: condition.withinDays,
      atLeast: condition.atLeast ?? null,
      atMost: condition.atMost ?? null,
      filters: (condition.filters ?? []).map(filterGroupFromJson),
    })),
    traits: (definition.traits ?? []).map(filterGroupFromJson),
  }
}

/** "did feature_used ≥3 in 30d", for lists and summaries. */
export function describeCondition(condition: ConditionValue): string {
  const verb = condition.mode === "didNot" ? "did not" : "did"
  const bounds =
    condition.atLeast !== null && condition.atMost !== null
      ? ` ${condition.atLeast}–${condition.atMost} times`
      : condition.atLeast !== null
        ? ` ≥${condition.atLeast}`
        : condition.atMost !== null
          ? ` ≤${condition.atMost}`
          : ""
  const filtered = condition.filters.length > 0 ? " (filtered)" : ""
  return `${verb} ${condition.event}${bounds} in ${condition.withinDays}d${filtered}`
}

export function describeCohort(cohort: Pick<Cohort, "definition">): string {
  const value = fromWireDefinition(cohort.definition)
  if (value.kind === "static") return "An uploaded list of user IDs"
  const parts = value.conditions.map(describeCondition)
  if (value.traits.length > 0) {
    parts.push(`${value.traits.length} trait${value.traits.length === 1 ? "" : "s"}`)
  }
  return parts.join(" · ")
}

export interface MemberParse {
  ids: string[]
  duplicates: number
  /** One-based lines holding an ID over the limit. */
  tooLong: number[]
}

const MAX_MEMBER_ID_LENGTH = 1024

/** Trims, drops empty entries, and dedupes case-sensitively; commas and whitespace also separate. */
export function parseMemberIds(text: string): MemberParse {
  const seen = new Set<string>()
  const tooLong: number[] = []
  let duplicates = 0
  for (const [index, line] of text.split("\n").entries()) {
    for (const id of line.split(/[\s,]+/).filter(Boolean)) {
      if (id.length > MAX_MEMBER_ID_LENGTH) tooLong.push(index + 1)
      else if (seen.has(id)) duplicates += 1
      else seen.add(id)
    }
  }
  return { ids: [...seen], duplicates, tooLong: [...new Set(tooLong)] }
}
