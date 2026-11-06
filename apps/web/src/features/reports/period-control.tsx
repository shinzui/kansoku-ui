import { type RangePresetId, rangePresets } from "@kansoku-ui/api"
import { useNavigate } from "@tanstack/react-router"
import { useMemo } from "react"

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
  const selected = presets.find(
    (preset) =>
      preset.period.from.compare(report.current.from) === 0 &&
      preset.period.to.compare(report.current.to) === 0,
  )
  const options: SelectOption[] = presets.map((preset) => ({ id: preset.id, label: preset.label }))
  if (!selected) {
    options.push({
      id: CUSTOM,
      label: `Custom: ${formatDateRange(report.current.from, report.current.to)}`,
      disabled: true,
    })
  }
  return (
    <SimpleSelect
      label="Period"
      value={selected?.id ?? CUSTOM}
      options={options}
      className="w-auto min-w-44"
      testId="report-period"
      onChange={(id) => {
        const preset = presets.find((candidate) => candidate.id === id)
        if (!preset) return
        navigate((search) => ({
          ...search,
          from: preset.period.from.toString(),
          to: preset.period.to.toString(),
        }))
      }}
    />
  )
}
