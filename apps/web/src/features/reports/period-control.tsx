import { parseDate } from "@internationalized/date"
import { MAX_RANGE_DAYS, type RangePresetId, rangePresets } from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import { RangeCalendar } from "@kansoku-ui/ui/components/calendar"
import { Input } from "@kansoku-ui/ui/components/input"
import { Label } from "@kansoku-ui/ui/components/label"
import { Popover, PopoverTrigger, PopoverDialog } from "@kansoku-ui/ui/components/popover"
import { useNavigate } from "@tanstack/react-router"
import { useId, useMemo, useState } from "react"

import { type SelectOption, SimpleSelect } from "@/features/explore/simple-select"
import { formatDateRange } from "@/lib/format"

import { useReport } from "./report-context"
import type { ReportSearch } from "./search"

const PRESETS: ReadonlySet<RangePresetId> = new Set([
  "last-7-days",
  "last-14-days",
  "last-30-days",
  "last-90-days",
  "last-month",
])

const CUSTOM = "custom"

/** The navigation that changes the report's search and keeps everything else in it. */
export function useReportNavigate() {
  const navigate = useNavigate()
  return (update: (search: ReportSearch) => ReportSearch) =>
    void navigate({
      to: ".",
      search: (previous: ReportSearch) => update(previous),
    } as never)
}

/** Named periods of complete UTC days; a period from a link that is none of them shows as Custom. */
export function PeriodControl() {
  const report = useReport()
  const navigate = useReportNavigate()
  const presets = useMemo(
    () =>
      rangePresets
        .filter((preset) => PRESETS.has(preset.id))
        .map((preset) => ({ ...preset, period: preset.range(report.today, true) })),
    [report.today],
  )
  const choices =
    report.policy === "include-today"
      ? [
          {
            id: "today",
            label: "Today",
            period: { from: report.today, to: report.today.add({ days: 1 }) },
          },
          ...presets,
        ]
      : presets
  const selected = choices.find(
    (preset) =>
      preset.period.from.compare(report.current.from) === 0 &&
      preset.period.to.compare(report.current.to) === 0,
  )
  const options: SelectOption[] = choices.map((preset) => ({ id: preset.id, label: preset.label }))
  if (!selected) {
    options.push({
      id: CUSTOM,
      label: `Custom: ${formatDateRange(report.current.from, report.current.to)}`,
      disabled: true,
    })
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SimpleSelect
        label="Period"
        value={selected?.id ?? CUSTOM}
        options={options}
        className="w-auto min-w-44"
        testId="report-period"
        onChange={(id) => {
          const preset = choices.find((candidate) => candidate.id === id)
          if (!preset) return
          navigate((search) => ({
            ...search,
            from: preset.period.from.toString(),
            to: preset.period.to.toString(),
          }))
        }}
      />
      {report.policy === "include-today" ? <CustomRangeControl /> : null}
    </div>
  )
}

/** A draft is inclusive in the editor; only Apply writes an exclusive URL end. */
function CustomRangeControl() {
  const report = useReport()
  const navigate = useReportNavigate()
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState("")
  const [last, setLast] = useState("")
  const fromId = useId()
  const lastId = useId()
  let range: { start: ReturnType<typeof parseDate>; end: ReturnType<typeof parseDate> } | undefined
  try {
    const start = parseDate(from)
    const end = parseDate(last)
    if (
      start.toString() === from &&
      end.toString() === last &&
      start.compare(end) <= 0 &&
      end.compare(report.today) <= 0 &&
      end.compare(start) < MAX_RANGE_DAYS
    ) {
      range = { start, end }
    }
  } catch {
    /* Incomplete drafts stay editable. */
  }
  return (
    <PopoverTrigger
      isOpen={open}
      onOpenChange={(next) => {
        if (next) {
          setFrom(report.current.from.toString())
          setLast(report.current.to.subtract({ days: 1 }).toString())
        }
        setOpen(next)
      }}
    >
      <Button size="sm" variant="outline">
        Custom range
      </Button>
      <Popover placement="bottom end" className="w-80 max-w-[calc(100vw-2rem)]">
        <PopoverDialog
          aria-label="Custom report range"
          className="flex flex-col gap-3 outline-none"
        >
          <p className="text-xs text-muted-foreground">
            UTC dates, including the last day. Up to 366 days, through today.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor={fromId}>From (UTC)</Label>
              <Input
                id={fromId}
                type="date"
                max={report.today.toString()}
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor={lastId}>Last day (UTC)</Label>
              <Input
                id={lastId}
                type="date"
                max={report.today.toString()}
                value={last}
                onChange={(event) => setLast(event.target.value)}
              />
            </div>
          </div>
          <RangeCalendar
            aria-label="Report date range"
            maxValue={report.today}
            value={range ?? null}
            onChange={(value) => {
              setFrom(value.start.toString())
              setLast(value.end.toString())
            }}
          />
          {!range ? (
            <p role="status" className="text-xs text-muted-foreground">
              Choose 1–366 UTC days ending no later than today.
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onPress={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              isDisabled={!range}
              onPress={() => {
                if (!range) return
                const start = range.start.toString()
                const to = range.end.add({ days: 1 }).toString()
                navigate((search) => ({ ...search, from: start, to }))
                setOpen(false)
              }}
            >
              Apply
            </Button>
          </div>
        </PopoverDialog>
      </Popover>
    </PopoverTrigger>
  )
}
