import {
  type Cohort,
  type CohortDefinition,
  cohortDefinition,
  type CustomDefinition,
  customDefinition,
  DEFAULT_RELAY_PAGE,
  isRatioDefinition,
  MAX_RELAY_PAGE,
  MAX_STATIC_MEMBERS,
  type MetricDefinition,
  type SavedMetric,
} from "@kansoku-ui/api"

import { badRequest, Problem, RelayFault } from "./problems"
import { POPULATION_SIZE, userIdAt } from "./users"

export interface Page<Node> {
  edges: { node: Node; cursor: string }[]
  pageInfo: {
    hasNextPage: boolean
    hasPreviousPage: boolean
    startCursor?: string
    endCursor?: string
  }
}

function encodeCursor(kind: string, id: string): string {
  return Buffer.from(`${kind}:${id}`).toString("base64url")
}

function decodeCursor(kind: string, cursor: string, parameter: string): string {
  const text = Buffer.from(cursor, "base64url").toString()
  if (!text.startsWith(`${kind}:`)) {
    throw new RelayFault("invalid_cursor", "the cursor belongs to another ordering", parameter)
  }
  return text.slice(kind.length + 1)
}

function pageSize(params: URLSearchParams, name: string): number | null {
  const text = params.get(name)
  if (text === null) return null
  const size = Number(text)
  if (!Number.isInteger(size) || size < 0 || size > MAX_RELAY_PAGE) {
    throw new RelayFault("invalid_page_size", `${name} is 0..${MAX_RELAY_PAGE}`, name)
  }
  return size
}

/** Relay paging over rows already sorted by `key`, with kansoku's argument rules. */
export function paginate<Row>(
  rows: readonly Row[],
  params: URLSearchParams,
  kind: string,
  key: (row: Row) => string,
): Page<Row> {
  const first = pageSize(params, "first")
  const last = pageSize(params, "last")
  const after = params.get("after")
  const before = params.get("before")
  if (first !== null && last !== null) {
    throw new RelayFault("invalid_cursor_arguments", "first cannot be combined with last", "last")
  }
  if (first !== null && before !== null) {
    throw new RelayFault(
      "invalid_cursor_arguments",
      "first cannot be combined with before",
      "before",
    )
  }
  if (last !== null && after !== null) {
    throw new RelayFault("invalid_cursor_arguments", "last cannot be combined with after", "after")
  }
  let start = 0
  let end = rows.length
  if (after !== null) {
    const id = decodeCursor(kind, after, "after")
    start = rows.findIndex((row) => key(row) > id)
    if (start === -1) start = rows.length
  }
  if (before !== null) {
    const id = decodeCursor(kind, before, "before")
    const index = rows.findIndex((row) => key(row) >= id)
    end = index === -1 ? rows.length : index
  }
  const size = first ?? last ?? DEFAULT_RELAY_PAGE
  if (last !== null) start = Math.max(start, end - size)
  else end = Math.min(end, start + size)
  const selected = rows.slice(start, end)
  const edges = selected.map((node) => ({ node, cursor: encodeCursor(kind, key(node)) }))
  const startCursor = edges[0]?.cursor
  const endCursor = edges.at(-1)?.cursor
  return {
    edges,
    pageInfo: {
      hasNextPage: end < rows.length,
      hasPreviousPage: start > 0,
      ...(startCursor === undefined ? {} : { startCursor, endCursor: endCursor as string }),
    },
  }
}

function invalidCohort(detail: string) {
  return badRequest("invalid_cohort", detail)
}

function validateCohort(body: unknown): CohortDefinition {
  const parsed = cohortDefinition.safeParse(body)
  if (!parsed.success) throw invalidCohort(parsed.error.issues[0]?.message ?? "invalid definition")
  const definition = parsed.data
  if (definition.name.length === 0 || definition.name.length > 200) {
    throw invalidCohort("a cohort name has 1..200 characters")
  }
  for (const condition of definition.conditions ?? []) {
    if (Boolean(condition.did) === Boolean(condition.didNot)) {
      throw invalidCohort("a condition has exactly one of did or didNot")
    }
    for (const bound of [condition.atLeast, condition.atMost]) {
      if (bound != null && bound < 0) throw invalidCohort("occurrence bounds are nonnegative")
    }
  }
  const conditions = definition.conditions ?? []
  const traits = definition.traits ?? []
  if (definition.kind === "behavioural" && conditions.length === 0 && traits.length === 0) {
    throw invalidCohort("a behavioural cohort has conditions or traits")
  }
  for (const trait of traits) {
    const terms = "or" in trait ? trait.or : [trait]
    if (terms.some((term) => !term.dimension.startsWith("user:"))) {
      throw invalidCohort("traits accepts only governed user: filters")
    }
  }
  return definition
}

function invalidMetric(detail: string) {
  return badRequest("invalid_metric", detail)
}

function validateSimple(definition: MetricDefinition): void {
  if (definition.name.length === 0 || definition.name.length > 200) {
    throw invalidMetric("a definition name has 1..200 characters")
  }
  if (definition.eventNames.length === 0 || definition.eventNames.length > 100) {
    throw invalidMetric("eventNames has 1..100 names")
  }
  if (definition.aggregation === "ratio") {
    throw invalidMetric("a simple definition is count, unique_count, sum, average or percentile")
  }
  const needsProperty =
    definition.aggregation === "sum" ||
    definition.aggregation === "average" ||
    definition.aggregation === "percentile"
  if (needsProperty && !definition.aggregationProperty) {
    throw invalidMetric(`${definition.aggregation} requires aggregationProperty`)
  }
  const quantile = definition.quantile ?? null
  if (definition.aggregation === "percentile") {
    if (quantile === null || !Number.isFinite(quantile) || quantile <= 0 || quantile >= 1) {
      throw invalidMetric("percentile requires a finite quantile strictly between zero and one")
    }
  } else if (quantile !== null) {
    throw invalidMetric("quantile is only supported for percentile")
  }
  if (
    definition.groupBy.length > 2 ||
    new Set(definition.groupBy).size !== definition.groupBy.length
  ) {
    throw invalidMetric("groupBy takes up to two distinct dimensions")
  }
}

function validateDefinition(body: unknown): CustomDefinition {
  const parsed = customDefinition.safeParse(body)
  if (!parsed.success) throw invalidMetric(parsed.error.issues[0]?.message ?? "invalid definition")
  const definition = parsed.data
  if (isRatioDefinition(definition)) {
    for (const part of [definition.numerator, definition.denominator]) {
      if (part.aggregation === "percentile" || part.quantile != null) {
        throw invalidMetric("percentile is unsupported in ratios")
      }
      validateSimple(part)
      if (part.groupBy.length > 0 || part.timeGrain) {
        throw invalidMetric("ratio components have empty groupBy and no timeGrain")
      }
    }
    if (definition.name.length === 0 || definition.name.length > 200) {
      throw invalidMetric("a definition name has 1..200 characters")
    }
  } else {
    validateSimple(definition)
  }
  return definition
}

const stamp = (date: Date) => date.toISOString().replace(/\.\d+Z$/, "Z")
const byId = <Row extends { id: string }>(rows: Iterable<Row>) =>
  [...rows].toSorted((left, right) => left.id.localeCompare(right.id))

/** In-memory cohorts and definitions; restart or `POST /__fake/reset` to clear. */
export class Store {
  private readonly cohorts = new Map<string, Cohort>()
  private readonly members = new Map<string, string[]>()
  private readonly definitions = new Map<string, SavedMetric>()
  private readonly now: () => string
  private readonly newId: () => string

  private records = 0

  /**
   * Ids count up from a reset, because a cohort's answers derive from its id: a screenshot of a
   * chart comparing cohorts would change with every run otherwise. `now` is the real clock unless a
   * caller pins it, as the fixture script does.
   */
  constructor(options: { now?: (() => Date) | undefined } = {}) {
    this.now = () => stamp((options.now ?? (() => new Date()))())
    this.newId = () => {
      this.records += 1
      return `00000000-0000-4000-8000-${String(this.records).padStart(12, "0")}`
    }
  }

  reset(): void {
    this.records = 0
    this.cohorts.clear()
    this.members.clear()
    this.definitions.clear()
  }

  listCohorts(params: URLSearchParams): Page<Cohort> {
    return paginate(byId(this.cohorts.values()), params, "c", (row) => row.id)
  }

  getCohort(id: string): Cohort {
    const cohort = this.cohorts.get(id)
    if (!cohort) throw new Problem(404, "cohort_not_found", `no cohort ${id}`)
    return cohort
  }

  createCohort(body: unknown): Cohort {
    const definition = validateCohort(body)
    this.assertCohortNameFree(definition.name)
    const at = this.now()
    const cohort = { id: this.newId(), definition, createdAt: at, updatedAt: at }
    this.cohorts.set(cohort.id, cohort)
    return cohort
  }

  updateCohort(id: string, body: unknown): Cohort {
    const existing = this.getCohort(id)
    const definition = validateCohort(body)
    if (definition.kind !== existing.definition.kind) {
      throw invalidCohort("updating a definition preserves its kind")
    }
    this.assertCohortNameFree(definition.name, id)
    const updated = { ...existing, definition, updatedAt: this.now() }
    this.cohorts.set(id, updated)
    return updated
  }

  deleteCohort(id: string): void {
    this.getCohort(id)
    this.cohorts.delete(id)
    this.members.delete(id)
  }

  private assertCohortNameFree(name: string, except?: string) {
    for (const cohort of this.cohorts.values()) {
      if (cohort.definition.name === name && cohort.id !== except) {
        throw invalidCohort(`a cohort named ${name} already exists`)
      }
    }
  }

  replaceMembers(id: string, body: unknown): { size: number } {
    const cohort = this.getCohort(id)
    if (cohort.definition.kind !== "static") {
      throw invalidCohort("only a static cohort has an uploaded member list")
    }
    const userIds = (body as { userIds?: unknown } | null)?.userIds
    if (
      !Array.isArray(userIds) ||
      userIds.length > MAX_STATIC_MEMBERS ||
      userIds.some(
        (value) => typeof value !== "string" || value.length === 0 || value.length > 1024,
      )
    ) {
      throw invalidCohort(
        `at most ${MAX_STATIC_MEMBERS} nonempty IDs of at most 1024 characters are accepted`,
      )
    }
    const unique = [...new Set(userIds as string[])].toSorted()
    this.members.set(id, unique)
    return { size: unique.length }
  }

  /**
   * Static members as uploaded; a behavioural cohort's are the first `seedSize` users of the fake's
   * population (`users.ts`), so every member is a user the fake can profile.
   */
  membersOf(id: string, seedSize: number): string[] {
    const cohort = this.getCohort(id)
    if (cohort.definition.kind === "static") return this.members.get(id) ?? []
    return Array.from({ length: Math.min(seedSize, POPULATION_SIZE) }, (_, index) =>
      userIdAt(index),
    )
  }

  listDefinitions(params: URLSearchParams): Page<SavedMetric> {
    return paginate(byId(this.definitions.values()), params, "d", (row) => row.id)
  }

  getDefinition(id: string): SavedMetric {
    const definition = this.definitions.get(id)
    if (!definition) throw new Problem(404, "metric_not_found", `no definition ${id}`)
    return definition
  }

  findDefinitionByName(name: string): CustomDefinition | undefined {
    for (const saved of this.definitions.values()) {
      if (saved.definition.name === name) return saved.definition
    }
    return undefined
  }

  createDefinition(body: unknown): SavedMetric {
    const definition = validateDefinition(body)
    this.assertDefinitionNameFree(definition.name)
    const at = this.now()
    const saved = { id: this.newId(), definition, createdAt: at, updatedAt: at }
    this.definitions.set(saved.id, saved)
    return saved
  }

  updateDefinition(id: string, body: unknown): SavedMetric {
    const existing = this.getDefinition(id)
    const definition = validateDefinition(body)
    this.assertDefinitionNameFree(definition.name, id)
    const updated = { ...existing, definition, updatedAt: this.now() }
    this.definitions.set(id, updated)
    return updated
  }

  deleteDefinition(id: string): void {
    this.getDefinition(id)
    this.definitions.delete(id)
  }

  private assertDefinitionNameFree(name: string, except?: string) {
    for (const saved of this.definitions.values()) {
      if (saved.definition.name === name && saved.id !== except) {
        throw invalidMetric(`a definition named ${name} already exists`)
      }
    }
  }
}
