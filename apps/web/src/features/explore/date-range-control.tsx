import { type CalendarDate, parseDate } from "@internationalized/date"
import {
  isClosedDayRoute,
  type MetricRoute,
  type QueryGrain,
  type RangePresetId,
  rangePresets,
  type TimeGrain,
  todayUtc,
  WHOLE_RANGE,
} from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import { RangeCalendar } from "@kansoku-ui/ui/components/calendar"
import { Input } from "@kansoku-ui/ui/components/input"
import { Label } from "@kansoku-ui/ui/components/label"
import { Popover, PopoverTrigger } from "@kansoku-ui/ui/components/popover"
import { ToggleGroup, ToggleGroupItem } from "@kansoku-ui/ui/components/toggle-group"
import { useId, useMemo } from "react"

import { formatDateRange } from "@/lib/format"

import { grainsFor } from "./routes"
import { SimpleSelect } from "./simple-select"

export interface DateRangeValue {
  from: string
  to: string
  timeGrain?: QueryGrain | undefined
}

const PRESET_IDS: readonly RangePresetId[] = [
  "last-7-days",
  "last-30-days",
  "last-90-days",
  "this-month",
  "last-month",
  "year-to-date",
]

const GRAIN_LABELS: Record<TimeGrain, string> = {
  hour: "Hour",
  day: "Day",
  week: "Week",
  month: "Month",
}

function parseOrNull(text: string): CalendarDate | null {
  try {
    return parseDate(text)
  } catch {
    return null
  }
}

/** Which preset the value is, today, so the toggle shows it as selected. */
export function presetIdOf(
  value: Pick<DateRangeValue, "from" | "to">,
  today: CalendarDate,
  closedDay: boolean,
): RangePresetId | null {
  for (const preset of rangePresets) {
    const { from, to } = preset.range(today, closedDay)
    if (from.toString() === value.from && to.toString() === value.to) return preset.id
  }
  return null
}

/**
 * The half-open UTC range and grain of a query. Grains the route rejects are greyed out; a closed-day
 * route's presets end at today, and the control says why.
 */
export function DateRangeControl({
  route,
  value,
  onChange,
  window,
  wholeRange = false,
}: {
  route: MetricRoute
  value: DateRangeValue
  onChange: (value: DateRangeValue) => void
  /** The `users` window, which narrows the grains. */
  window?: string | undefined
  /** Whether the query can total the whole range (`timeGrain=none`, kansoku's IR-4). */
  wholeRange?: boolean | undefined
}) {
  const closedDay = isClosedDayRoute(route)
  const today = useMemo(() => todayUtc(), [])
  const grains = grainsFor(route, window)
  const fromId = useId()
  const toId = useId()
  const selectedPreset = presetIdOf(value, today, closedDay)
  const from = parseOrNull(value.from)
  const to = parseOrNull(value.to)

  return (
    <div className="flex flex-col gap-2" data-testid="date-range-control">
      <ToggleGroup
        aria-label="Range preset"
        selectionMode="single"
        size="sm"
        variant="outline"
        spacing={1}
        className="flex-wrap"
        selectedKeys={selectedPreset ? [selectedPreset] : []}
        onSelectionChange={(keys) => {
          const [id] = [...keys]
          const preset = rangePresets.find((candidate) => candidate.id === id)
          if (!preset) return
          const range = preset.range(today, closedDay)
          onChange({ ...value, from: range.from.toString(), to: range.to.toString() })
        }}
      >
        {PRESET_IDS.map((id) => (
          <ToggleGroupItem key={id} id={id} className="text-xs">
            {rangePresets.find((preset) => preset.id === id)?.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1">
          <Label htmlFor={fromId} className="text-xs">
            From
          </Label>
          <Input
            id={fromId}
            type="date"
            className="h-8 text-xs"
            value={value.from}
            onChange={(event) => onChange({ ...value, from: event.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={toId} className="text-xs">
            To (exclusive)
          </Label>
          <Input
            id={toId}
            type="date"
            className="h-8 text-xs"
            value={value.to}
            onChange={(event) => onChange({ ...value, to: event.target.value })}
          />
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground" data-testid="range-summary">
          {from && to ? formatDateRange(from, to) : "Choose a range"}
        </p>
        <PopoverTrigger>
          <Button size="xs" variant="outline">
            Calendar
          </Button>
          <Popover className="w-auto" placement="bottom end">
            <RangeCalendar
              aria-label="Date range"
              visibleDuration={{ months: 2 }}
              {...(from && to && to.compare(from) > 0
                ? { value: { start: from, end: to.subtract({ days: 1 }) } }
                : {})}
              onChange={(range) =>
                onChange({
                  ...value,
                  from: range.start.toString(),
                  // The calendar's end is inclusive; a query's `to` is exclusive.
                  to: range.end.add({ days: 1 }).toString(),
                })
              }
            />
          </Popover>
        </PopoverTrigger>
      </div>
      {closedDay ? (
        <p className="text-xs text-muted-foreground" data-testid="closed-day-note">
          This metric needs complete days, so its range ends at today.
        </p>
      ) : null}
      {grains.length > 0 ? (
        <SimpleSelect
          label="Time grain"
          value={value.timeGrain ?? "day"}
          options={[
            ...(["hour", "day", "week", "month"] as const).map((grain) => ({
              id: grain,
              label: GRAIN_LABELS[grain],
              disabled: !grains.includes(grain),
            })),
            { id: WHOLE_RANGE, label: "Whole range", disabled: !wholeRange },
          ]}
          onChange={(grain) => onChange({ ...value, timeGrain: grain as QueryGrain })}
        />
      ) : null}
    </div>
  )
}
