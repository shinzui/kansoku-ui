import type { FilterOp, MetricFilter, MetricFilterTerm } from "../wire/cohort"

export type FilterScalar = string | number | boolean

export interface FilterTerm {
  dimension: string
  op: FilterOp
  value?: FilterScalar | FilterScalar[]
}

/** OR within a group, AND across groups: exactly kansoku's grammar. */
export interface FilterGroup {
  terms: FilterTerm[]
}

function termToJson(term: FilterTerm): MetricFilterTerm {
  return term.op === "set" || term.op === "unset"
    ? { dimension: term.dimension, op: term.op }
    : { dimension: term.dimension, op: term.op, value: term.value }
}

/** The single-term object, or `{or: [...]}` for alternatives. */
export function filterGroupToJson(group: FilterGroup): MetricFilter {
  const [only] = group.terms
  return group.terms.length === 1 && only ? termToJson(only) : { or: group.terms.map(termToJson) }
}

/** The inverse of `filterGroupToJson`, for wire filters such as cohort conditions. */
export function filterGroupFromJson(filter: MetricFilter): FilterGroup {
  const terms = "or" in filter ? filter.or : [filter]
  return { terms: [...terms] }
}

function parsesAsJson(text: string): boolean {
  try {
    JSON.parse(text)
    return true
  } catch {
    return false
  }
}

/** Plain text stays bare; anything kansoku's shorthand would read as JSON is JSON-quoted. */
function operandToGrammar(value: FilterScalar | FilterScalar[] | undefined): string {
  if (typeof value === "string" && value.length > 0 && !parsesAsJson(value)) return value
  return JSON.stringify(value)
}

function termToGrammar(term: FilterTerm): string {
  const head = `${term.dimension}:${term.op}`
  return term.op === "set" || term.op === "unset" ? head : `${head}:${operandToGrammar(term.value)}`
}

/** A dimension the shorthand can split back: an optional namespace and a name without `:` or `|`. */
const SHORTHAND_DIMENSION = /^(?:(?:prop|user|org|session):)?[^:|]+$/

function fitsShorthand(group: FilterGroup, text: string): boolean {
  return (
    !text.includes("|") &&
    !text.trimStart().startsWith("{") &&
    group.terms.every((term) => SHORTHAND_DIMENSION.test(term.dimension))
  )
}

/**
 * The grammar string saved definitions store: `dimension:op:value|…`, falling back to the JSON
 * form whenever the shorthand could not round-trip (kansoku rejects a literal `|` in shorthand).
 */
export function filterGroupToGrammar(group: FilterGroup): string {
  const pieces = group.terms.map(termToGrammar)
  return pieces.every((piece, index) =>
    fitsShorthand({ terms: [group.terms[index] as FilterTerm] }, piece),
  )
    ? pieces.join("|")
    : JSON.stringify(filterGroupToJson(group))
}

const OPERAND_OPS = new Set<string>(["eq", "neq", "in", "contains", "gt", "lt"])

function operandFromGrammar(op: string, text: string): FilterScalar | FilterScalar[] {
  try {
    const parsed: unknown = JSON.parse(text)
    if (typeof parsed === "string" || typeof parsed === "number" || typeof parsed === "boolean") {
      return parsed
    }
    if (op === "in" && Array.isArray(parsed)) return parsed as FilterScalar[]
  } catch {
    // Not JSON: the operand is plain text.
  }
  return text
}

function termFromGrammar(piece: string): FilterTerm {
  const parts = piece.split(":")
  const prefixed =
    parts[0] === "prop" || parts[0] === "user" || parts[0] === "org" || parts[0] === "session"
  const dimension = prefixed ? `${parts[0]}:${parts[1]}` : (parts[0] ?? "")
  const [op, ...operand] = parts.slice(prefixed ? 2 : 1)
  if (dimension.length === 0 || op === undefined) {
    throw new Error(`expected dimension:op:value in filter "${piece}"`)
  }
  if ((op === "set" || op === "unset") && operand.length === 0) return { dimension, op }
  if (!OPERAND_OPS.has(op) || operand.length === 0) {
    throw new Error(`expected dimension:op:value in filter "${piece}"`)
  }
  return {
    dimension,
    op: op as FilterOp,
    value: operandFromGrammar(op, operand.join(":")),
  }
}

/** Reads a saved grammar string, shorthand or JSON, as kansoku's own parser does. */
export function parseFilterGrammar(text: string): FilterGroup {
  if (text.trimStart().startsWith("{")) {
    return filterGroupFromJson(JSON.parse(text) as MetricFilter)
  }
  return { terms: text.split("|").map(termFromGrammar) }
}
