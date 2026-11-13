import { parseDate } from "@internationalized/date"
import {
  MAX_RETENTION_OFFSETS,
  MAX_RETENTION_PERIOD_OFFSET,
  periodStart,
  type RetentionPeriod,
} from "@kansoku-ui/api"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { Input } from "@kansoku-ui/ui/components/input"
import { Switch } from "@kansoku-ui/ui/components/switch"
import { ChevronDownIcon, ChevronRightIcon, XIcon } from "lucide-react"
import { useId, useState } from "react"

import { DateRangeControl, EventPicker, FilterEditor, SimpleSelect } from "@/features/explore"

import { ChoiceToggle, Section } from "../controls"
import { GroupByFields } from "../funnel/funnel-builder"
import {
  addOffset,
  DEFAULT_OFFSETS,
  offsetsUpTo,
  type OffsetsMode,
  periodsOf,
  type RetentionState,
} from "./retention-state"

/** A side's filter selects that side's events: event names and properties, never people. */
const EVENT_NAMESPACES = ["builtin", "prop"] as const

const PERIOD_LABELS: Record<RetentionPeriod, { plural: string; one: string }> = {
  day: { plural: "Days", one: "day" },
  week: { plural: "Weeks", one: "week" },
  month: { plural: "Months", one: "month" },
}

/** The "N periods" a newly chosen period starts with. */
const DEFAULT_PERIODS: Record<RetentionPeriod, number> = { day: 7, week: 7, month: 6 }

const CUSTOM = "custom"

export function maxPeriods(period: RetentionPeriod): number {
  return Math.min(MAX_RETENTION_OFFSETS, MAX_RETENTION_PERIOD_OFFSET[period])
}

/** How the panel edits offsets: custom only for days; otherwise "N periods". */
export function offsetsModeOf(state: RetentionState): OffsetsMode {
  const period = state.period ?? "day"
  if (period !== "day") return "periods"
  if (state.offsetsMode) return state.offsetsMode
  return periodsOf(state.days ?? DEFAULT_OFFSETS) === null ? "custom" : "periods"
}

/** The fields a change of period sets: N kept when it fits, else the period's default. */
export function changePeriod(
  state: RetentionState,
  period: RetentionPeriod,
): Partial<RetentionState> {
  const current =
    offsetsModeOf(state) === "periods" ? periodsOf(state.days ?? DEFAULT_OFFSETS) : null
  const periods = Math.min(current ?? DEFAULT_PERIODS[period], maxPeriods(period))
  return {
    period: period === "day" ? undefined : period,
    days: offsetsUpTo(periods),
    offsetsMode: "periods",
    // A day-N trend offset means nothing in weeks.
    trendOffset: undefined,
  }
}

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
})

function alignedNote(from: string, period: RetentionPeriod): string | null {
  if (period === "day") return null
  let start
  try {
    start = periodStart(parseDate(from), period)
  } catch {
    return null
  }
  const text = dayFormat.format(new Date(`${start.toString()}T00:00:00Z`))
  return `Cohorts start ${text}.`
}

function OffsetsEditor({
  value,
  onChange,
}: {
  value: readonly number[]
  onChange: (offsets: number[]) => void
}) {
  const [draft, setDraft] = useState("")
  const full = value.length >= MAX_RETENTION_OFFSETS
  const add = () => {
    if (draft.trim() === "") return
    onChange(addOffset(value, Number(draft)))
    setDraft("")
  }
  return (
    <Section label="Offsets">
      <div className="flex flex-wrap gap-1" data-testid="offsets">
        {value.map((offset) => (
          <Badge key={offset} variant="secondary" className="gap-1">
            {offset}
            <button
              type="button"
              aria-label={`Remove offset ${offset}`}
              onClick={() => onChange(value.filter((other) => other !== offset))}
            >
              <XIcon className="size-3" />
            </button>
          </Badge>
        ))}
      </div>
      <div className="flex items-center gap-1">
        <Input
          aria-label="Add offset"
          className="h-7 text-xs"
          type="number"
          min={1}
          max={365}
          disabled={full}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault()
              add()
            }
          }}
        />
        <Button size="xs" variant="outline" isDisabled={full} onPress={add}>
          Add
        </Button>
        <Button size="xs" variant="ghost" onPress={() => onChange(DEFAULT_OFFSETS)}>
          Reset
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {full
          ? `At most ${MAX_RETENTION_OFFSETS} offsets.`
          : "Days after the cohort day, 1 to 365. Offset 0 is always the cohort size."}
      </p>
    </Section>
  )
}

/** One side of the question: its event ("Any activity" when none) and its own filters. */
function EventSide({
  label,
  testId,
  event,
  filters,
  onEvent,
  onFilters,
}: {
  label: string
  testId: string
  event: string | undefined
  filters: RetentionState["startFilters"]
  onEvent: (event: string | undefined) => void
  onFilters: (filters: NonNullable<RetentionState["startFilters"]>) => void
}) {
  return (
    <section className="flex flex-col gap-2" data-testid={testId} aria-label={label}>
      <div className="flex items-center justify-between gap-2">
        {/* The chosen event can sit scrolled out of the picker's list, so the label names it. */}
        <span className="min-w-0 truncate text-xs font-medium">
          {label}
          {event ? (
            <>
              {" "}
              <span className="font-mono font-normal" data-testid={`${testId}-event`}>
                {event}
              </span>
            </>
          ) : null}
        </span>
        <Button
          size="xs"
          variant={event ? "ghost" : "secondary"}
          aria-pressed={!event}
          onPress={() => onEvent(undefined)}
        >
          Any activity
        </Button>
      </div>
      <EventPicker
        label={`${label} event`}
        value={event ? [event] : []}
        allowCustom
        onChange={([next]) => onEvent(next)}
      />
      <FilterEditor
        value={filters ?? []}
        selectedEvents={event ? [event] : []}
        allowedNamespaces={EVENT_NAMESPACES}
        onChange={onFilters}
      />
    </section>
  )
}

/** The Retention tab's options: a cohort analysis read top to bottom (EP-36). */
export function RetentionOptions({
  state,
  patch,
}: {
  state: RetentionState
  patch: (fields: Partial<RetentionState>) => void
}) {
  const [advanced, setAdvanced] = useState(false)
  const advancedId = useId()
  const period = state.period ?? "day"
  const mode = offsetsModeOf(state)
  const days = state.days ?? DEFAULT_OFFSETS
  const periods = periodsOf(days)
  const organizations = state.aggregate === "organizations"
  const note = alignedNote(state.from, period)
  const { plural, one } = PERIOD_LABELS[period]
  const periodOptions = [
    ...offsetsUpTo(maxPeriods(period)).map((n) => ({
      id: String(n),
      label: `${n} ${n === 1 ? "period" : "periods"}`,
    })),
    ...(period === "day" ? [{ id: CUSTOM, label: "Custom offsets…" }] : []),
  ]
  return (
    <>
      <div className="flex flex-col gap-1">
        <DateRangeControl
          route="retention"
          value={{ from: state.from, to: state.to, timeGrain: "day" }}
          onChange={({ from, to }) => patch({ from, to })}
        />
        {note ? (
          <p className="text-xs text-muted-foreground" data-testid="retention-aligned">
            {note}
          </p>
        ) : null}
      </div>
      <EventSide
        label="First did"
        testId="retention-start"
        event={state.startEvent}
        filters={state.startFilters}
        onEvent={(startEvent) => patch({ startEvent })}
        onFilters={(startFilters) =>
          patch({ startFilters: startFilters.length > 0 ? startFilters : undefined })
        }
      />
      <EventSide
        label="Came back and did"
        testId="retention-return"
        event={state.returnEvent}
        filters={state.returnFilters}
        onEvent={(returnEvent) => patch({ returnEvent })}
        onFilters={(returnFilters) =>
          patch({ returnFilters: returnFilters.length > 0 ? returnFilters : undefined })
        }
      />
      <div className="flex flex-col gap-2" data-testid="retention-period">
        <ChoiceToggle
          label="Measured in"
          value={period}
          options={(["day", "week", "month"] as const).map((id) => ({
            id,
            label: PERIOD_LABELS[id].plural,
          }))}
          onChange={(next) => patch(changePeriod(state, next))}
        />
        <SimpleSelect
          label="Periods"
          value={mode === "custom" ? CUSTOM : String(periods ?? "")}
          options={periodOptions}
          onChange={(id) =>
            id === CUSTOM
              ? patch({ offsetsMode: "custom" })
              : patch({ days: offsetsUpTo(Number(id)), offsetsMode: "periods" })
          }
        />
        {mode === "custom" ? (
          <OffsetsEditor value={days} onChange={(next) => patch({ days: next })} />
        ) : (
          <p className="text-xs text-muted-foreground">
            {plural} 1 to {periods ?? days.length} after each cohort&apos;s {one}; {one} 0 is the
            cohort size.
          </p>
        )}
      </div>
      <Section label="Filters on both events">
        <FilterEditor
          value={state.filters}
          selectedEvents={[state.startEvent, state.returnEvent].filter((event): event is string =>
            Boolean(event),
          )}
          onChange={(filters) => patch({ filters })}
        />
      </Section>
      <div className="flex flex-col gap-3" data-testid="retention-advanced">
        <Button
          size="xs"
          variant="ghost"
          className="self-start"
          aria-expanded={advanced}
          aria-controls={advancedId}
          onPress={() => setAdvanced(!advanced)}
        >
          {advanced ? <ChevronDownIcon /> : <ChevronRightIcon />} Advanced
        </Button>
        {advanced ? (
          <div id={advancedId} className="flex flex-col gap-4">
            <ChoiceToggle
              label="Mode"
              description
              value={state.mode ?? "on"}
              options={[
                {
                  id: "on",
                  label: `In that ${one}`,
                  description: `Active at any time in the cohort's ${one} + N.`,
                },
                {
                  id: "on_or_after",
                  label: "On or after",
                  description: `Any activity from the cohort's ${one} + N through the largest offset.`,
                },
              ]}
              onChange={(next) => patch({ mode: next })}
            />
            <ChoiceToggle
              label="Cohort basis"
              description
              value={state.cohort ?? "window"}
              options={[
                {
                  id: "window",
                  label: "First in range",
                  description: "First matching activity inside the range.",
                },
                {
                  id: "lifetime",
                  label: "First in history",
                  description:
                    "First activity over retained history; subjects first seen before the range are excluded.",
                },
              ]}
              onChange={(cohort) => patch({ cohort })}
            />
            <GroupByFields
              value={state.groupBy}
              selectedEvents={[]}
              onChange={(groupBy) => patch({ groupBy })}
            />
            <Switch
              size="sm"
              className="text-xs"
              isSelected={state.includeBots === true}
              onChange={(includeBots) => patch({ includeBots })}
            >
              Include bots
            </Switch>
            <ChoiceToggle
              label="Aggregate"
              value={state.aggregate ?? "users"}
              options={[
                { id: "users", label: "Users" },
                { id: "organizations", label: "Organizations" },
              ]}
              onChange={(aggregate) =>
                patch(aggregate === "users" ? { aggregate, attribution: undefined } : { aggregate })
              }
            />
            {organizations ? (
              <Section label="Attribution">
                <SimpleSelect
                  label="Attribution"
                  value={state.attribution ?? "event"}
                  options={[
                    { id: "event", label: "Event" },
                    { id: "user_organization", label: "User organization" },
                  ]}
                  onChange={(attribution) =>
                    patch({ attribution: attribution as RetentionState["attribution"] })
                  }
                />
              </Section>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  )
}
