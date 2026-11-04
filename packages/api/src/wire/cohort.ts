import { z } from "zod"

export const filterOp = z.enum(["eq", "neq", "in", "contains", "gt", "lt", "set", "unset"])
export type FilterOp = z.infer<typeof filterOp>

const filterScalar = z.union([z.string(), z.number(), z.boolean()])

export const metricFilterTerm = z.strictObject({
  dimension: z.string().min(1),
  op: filterOp,
  value: z.union([filterScalar, z.array(filterScalar)]).optional(),
})
export type MetricFilterTerm = z.infer<typeof metricFilterTerm>

/** One AND group on the wire: a single term, or `{or: [...]}` with non-nested alternatives. */
export const metricFilter = z.union([
  metricFilterTerm,
  z.strictObject({ or: z.array(metricFilterTerm).min(1) }),
])
export type MetricFilter = z.infer<typeof metricFilter>

export const cohortCondition = z.object({
  did: z.string().nullish(),
  didNot: z.string().nullish(),
  withinDays: z.number().int().min(1).max(365),
  atLeast: z.number().int().nullish(),
  atMost: z.number().int().nullish(),
  filters: z.array(metricFilter).nullish(),
})
export type CohortCondition = z.infer<typeof cohortCondition>

export const cohortDefinition = z.object({
  name: z.string(),
  kind: z.enum(["behavioural", "static"]),
  conditions: z.array(cohortCondition).max(4).nullish(),
  traits: z.array(metricFilter).nullish(),
})
export type CohortDefinition = z.infer<typeof cohortDefinition>

export const cohort = z.object({
  id: z.string(),
  definition: cohortDefinition,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type Cohort = z.infer<typeof cohort>

export const cohortMembers = z.object({ userIds: z.array(z.string()).max(50_000) })
export type CohortMembers = z.infer<typeof cohortMembers>

export const cohortSize = z.object({ size: z.number().int() })
export type CohortSize = z.infer<typeof cohortSize>
