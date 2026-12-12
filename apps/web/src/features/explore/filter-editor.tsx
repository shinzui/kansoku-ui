import {
  type FilterGroup,
  type FilterScalar,
  type FilterTerm,
  MAX_FILTER_GROUPS,
  MAX_FILTER_JSON_BYTES,
  MAX_IN_VALUES,
  MAX_OR_TERMS,
  USER_ID_DIMENSION,
  validateFilterGroups,
} from "@kansoku-ui/api"
import { filterGroupToJson } from "@kansoku-ui/api/query"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { Input } from "@kansoku-ui/ui/components/input"
import { PlusIcon, XIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { nameOf, PersonLabel, personOf, usePeople } from "@/features/users/people"
import { PersonPicker } from "@/features/users/person-picker"

import { CohortInfo, useDimensionSources } from "./dimension-picker"
import { dimensionOptions, dimensionTypeOf, type DimensionType, namespaceLabel } from "./dimensions"
import type { Namespace } from "./routes"
import { SimpleSelect } from "./simple-select"

type FilterOp = FilterTerm["op"]

const EVERY_NAMESPACE: readonly Namespace[] = ["builtin", "prop", "user", "org", "cohort"]
const COHORT_DIMENSION = "cohort"

/** The operators a dimension's type allows; the operand follows from the operator. */
export function operatorsFor(dimension: string, type: DimensionType): readonly FilterOp[] {
  if (dimension === COHORT_DIMENSION) return ["eq", "neq"]
  if (dimension === USER_ID_DIMENSION) return ["eq", "neq", "in"]
  if (type === "boolean") return ["eq", "neq", "set", "unset"]
  if (type === "number") return ["eq", "neq", "in", "gt", "lt", "set", "unset"]
  return ["eq", "neq", "in", "contains", "set", "unset"]
}

const OP_LABELS: Record<FilterOp, string> = {
  eq: "is",
  neq: "is not",
  in: "is any of",
  contains: "contains",
  gt: "greater than",
  lt: "less than",
  set: "is set",
  unset: "is unset",
}

/** Text as the dimension's scalar type; a number that does not parse stays text and fails bounds. */
export function parseScalar(text: string, type: DimensionType): FilterScalar {
  if (type === "number") {
    const number = Number(text)
    return text.trim().length > 0 && Number.isFinite(number) ? number : text
  }
  if (type === "boolean") return text === "true"
  return text
}

export function changeOp(term: FilterTerm, op: FilterOp, type: DimensionType): FilterTerm {
  if (op === "set" || op === "unset") return { dimension: term.dimension, op }
  if (op === "in") {
    const values = Array.isArray(term.value)
      ? term.value
      : term.value === undefined || term.value === ""
        ? []
        : [term.value]
    return { dimension: term.dimension, op, value: values }
  }
  const scalar = Array.isArray(term.value) ? term.value[0] : term.value
  const wanted = op === "contains" ? "string" : op === "gt" || op === "lt" ? "number" : type
  return {
    dimension: term.dimension,
    op,
    value: parseScalar(String(scalar ?? ""), wanted),
  }
}

const EMPTY_TERM: FilterTerm = { dimension: "source", op: "eq", value: "" }

/** Who a typed `user_id` is, when the directory names it (ADR-17); nothing otherwise. */
function UserIdPerson({ userId }: { userId: string }) {
  const person = personOf(usePeople([userId]), userId)
  return person ? (
    <span className="px-1 text-xs" data-testid="filter-user-person">
      <PersonLabel userId={userId} person={person} />
    </span>
  ) : null
}

function TokenField({
  values,
  onChange,
  type,
  people = false,
}: {
  values: readonly FilterScalar[]
  onChange: (values: FilterScalar[]) => void
  type: DimensionType
  /** The values are analytics IDs: name the ones the directory knows. */
  people?: boolean
}) {
  const [draft, setDraft] = useState("")
  const known = usePeople(people ? values.map(String) : [])
  const add = () => {
    const tokens = draft
      .split(",")
      .map((token) => token.trim())
      .filter((token) => token.length > 0)
    if (tokens.length === 0) return
    const parsed = tokens.map((token) => parseScalar(token, type))
    onChange([...new Set([...values, ...parsed])].slice(0, MAX_IN_VALUES))
    setDraft("")
  }
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-1" data-testid="filter-tokens">
        {values.map((value) => (
          <Badge
            key={String(value)}
            variant="secondary"
            className="gap-1"
            {...(people ? { title: String(value) } : {})}
          >
            {people ? nameOf(personOf(known, String(value)), String(value)) : String(value)}
            <button
              type="button"
              aria-label={`Remove ${String(value)}`}
              onClick={() => onChange(values.filter((other) => other !== value))}
            >
              <XIcon className="size-3" />
            </button>
          </Badge>
        ))}
      </div>
      <Input
        aria-label="Filter values"
        className="h-7 text-xs"
        placeholder={`Add values (${values.length}/${MAX_IN_VALUES})`}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={add}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === ",") {
            event.preventDefault()
            add()
          }
        }}
      />
    </div>
  )
}

function TermRow({
  term,
  dimensionItems,
  types,
  cohorts,
  onChange,
  onRemove,
}: {
  term: FilterTerm
  dimensionItems: readonly { id: string; label: string; group: string }[]
  types: (dimension: string) => DimensionType
  cohorts: readonly { id: string; definition: { name: string } }[]
  onChange: (term: FilterTerm) => void
  onRemove: () => void
}) {
  const type = types(term.dimension)
  const operators = operatorsFor(term.dimension, type)
  return (
    <div className="flex flex-col gap-1 rounded-md border p-1.5" data-testid="filter-term">
      <div className="flex items-center gap-1">
        <SimpleSelect
          label="Filter dimension"
          value={term.dimension}
          options={dimensionItems}
          onChange={(dimension) => {
            const nextType = types(dimension)
            const allowed = operatorsFor(dimension, nextType)
            onChange(
              changeOp(
                { dimension, op: term.op, value: "" },
                allowed.includes(term.op) ? term.op : "eq",
                nextType,
              ),
            )
          }}
        />
        <Button size="icon-xs" variant="ghost" aria-label="Remove filter" onPress={onRemove}>
          <XIcon />
        </Button>
      </div>
      <SimpleSelect
        label="Filter operator"
        value={term.op}
        options={operators.map((op) => ({ id: op, label: OP_LABELS[op] }))}
        onChange={(op) => onChange(changeOp(term, op as FilterOp, type))}
      />
      {term.op === "set" || term.op === "unset" ? null : term.dimension === COHORT_DIMENSION ? (
        <>
          <SimpleSelect
            label="Cohort"
            value={typeof term.value === "string" && term.value ? term.value : null}
            placeholder="Choose a cohort"
            options={cohorts.map((cohort) => ({ id: cohort.id, label: cohort.definition.name }))}
            onChange={(value) => onChange({ ...term, value })}
          />
          {typeof term.value === "string" && term.value ? <CohortInfo id={term.value} /> : null}
        </>
      ) : term.op === "in" ? (
        <TokenField
          values={Array.isArray(term.value) ? term.value : []}
          type={type}
          people={term.dimension === USER_ID_DIMENSION}
          onChange={(value) => onChange({ ...term, value })}
        />
      ) : type === "boolean" ? (
        <SimpleSelect
          label="Filter value"
          value={String(term.value === true)}
          options={[
            { id: "true", label: "true" },
            { id: "false", label: "false" },
          ]}
          onChange={(value) => onChange({ ...term, value: value === "true" })}
        />
      ) : (
        <>
          <Input
            aria-label="Filter value"
            className="h-7 text-xs"
            type={term.op === "gt" || term.op === "lt" ? "number" : "text"}
            value={String(term.value ?? "")}
            onChange={(event) =>
              onChange({
                ...term,
                value: parseScalar(
                  event.target.value,
                  term.op === "contains"
                    ? "string"
                    : term.op === "gt" || term.op === "lt"
                      ? "number"
                      : type,
                ),
              })
            }
          />
          {term.dimension === USER_ID_DIMENSION && typeof term.value === "string" && term.value ? (
            <UserIdPerson userId={term.value} />
          ) : null}
        </>
      )}
      {term.dimension === USER_ID_DIMENSION && term.op !== "set" && term.op !== "unset" ? (
        <PersonPicker
          label="Find a user by name"
          className="w-full"
          onSelect={(subject) => {
            if (term.op !== "in") return onChange({ ...term, value: subject })
            const values = Array.isArray(term.value) ? term.value : []
            if (!values.includes(subject)) onChange({ ...term, value: [...values, subject] })
          }}
        />
      ) : null}
    </div>
  )
}

/**
 * AND groups of OR terms, exactly kansoku's grammar: one card per group, one row per alternative,
 * operators and operands by the dimension's type, and every bound shown before it would be refused.
 */
export function FilterEditor({
  value,
  onChange,
  selectedEvents,
  allowedNamespaces = EVERY_NAMESPACE,
  allowUserId = false,
}: {
  value: readonly FilterGroup[]
  onChange: (groups: FilterGroup[]) => void
  selectedEvents: readonly string[]
  /** Restricts the namespaces offered: strict funnels and cohort traits take only `user`. */
  allowedNamespaces?: readonly Namespace[]
  /** Offers kansoku's `user_id` (IR-18), on the routes that accept it. */
  allowUserId?: boolean
}) {
  const { properties, cohorts } = useDimensionSources(selectedEvents)
  const dimensionItems = useMemo(() => {
    const options = dimensionOptions({
      namespaces: allowedNamespaces.filter((namespace) => namespace !== "cohort"),
      properties,
      cohorts: [],
    }).map((option) => ({
      id: option.id,
      label: option.label,
      group: namespaceLabel(option.namespace),
    }))
    const userId = allowUserId
      ? [{ id: USER_ID_DIMENSION, label: "user ID", group: namespaceLabel("user") }]
      : []
    return allowedNamespaces.includes("cohort")
      ? [
          ...options,
          ...userId,
          { id: COHORT_DIMENSION, label: "cohort", group: namespaceLabel("cohort") },
        ]
      : [...options, ...userId]
  }, [allowedNamespaces, properties, allowUserId])
  const types = (dimension: string): DimensionType =>
    dimension === USER_ID_DIMENSION ? "string" : dimensionTypeOf(dimension, properties)
  const firstDimension = dimensionItems[0]?.id ?? EMPTY_TERM.dimension
  const newTerm: FilterTerm = { dimension: firstDimension, op: "eq", value: "" }

  const setGroup = (index: number, group: FilterGroup | null) => {
    const next = [...value]
    if (group === null || group.terms.length === 0) next.splice(index, 1)
    else next[index] = group
    onChange(next)
  }

  const bytes = value.reduce(
    (total, group) => total + JSON.stringify(filterGroupToJson(group)).length,
    0,
  )
  const problems = validateFilterGroups(value)
  return (
    <div className="flex flex-col gap-2" data-testid="filter-editor">
      {value.map((group, groupIndex) => (
        <fieldset
          // Groups have no identity of their own; a position is what a removal shifts.
          // oxlint-disable-next-line react/no-array-index-key
          key={groupIndex}
          className="flex flex-col gap-1 rounded-md border bg-muted/30 p-1.5"
          data-testid="filter-group"
        >
          <legend className="px-1 text-xs text-muted-foreground">
            {groupIndex === 0 ? "Where" : "And"}
          </legend>
          {group.terms.map((term, termIndex) => (
            <div
              // oxlint-disable-next-line react/no-array-index-key
              key={termIndex}
              className="flex flex-col gap-1"
            >
              {termIndex > 0 ? (
                <span className="px-1 text-xs text-muted-foreground">or</span>
              ) : null}
              <TermRow
                term={term}
                dimensionItems={dimensionItems}
                types={types}
                cohorts={cohorts}
                onChange={(next) => {
                  const terms = [...group.terms]
                  terms[termIndex] = next
                  setGroup(groupIndex, { terms })
                }}
                onRemove={() =>
                  setGroup(groupIndex, {
                    terms: group.terms.filter((_, index) => index !== termIndex),
                  })
                }
              />
            </div>
          ))}
          <Button
            size="xs"
            variant="ghost"
            className="self-start"
            isDisabled={group.terms.length >= MAX_OR_TERMS}
            onPress={() => setGroup(groupIndex, { terms: [...group.terms, newTerm] })}
          >
            <PlusIcon /> Add OR
          </Button>
        </fieldset>
      ))}
      <div className="flex items-center justify-between gap-2">
        <Button
          size="xs"
          variant="outline"
          isDisabled={value.length >= MAX_FILTER_GROUPS}
          onPress={() => onChange([...value, { terms: [newTerm] }])}
        >
          <PlusIcon /> Add filter
        </Button>
        {value.length > 0 ? (
          <span className="text-xs text-muted-foreground" data-testid="filter-bytes">
            {bytes} / {MAX_FILTER_JSON_BYTES} bytes
          </span>
        ) : null}
      </div>
      {problems.map((problem) => (
        <p key={problem.message} role="alert" className="text-xs text-destructive">
          {problem.message}
        </p>
      ))}
    </div>
  )
}
