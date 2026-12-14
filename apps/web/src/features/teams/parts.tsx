import type { CalendarDate } from "@internationalized/date"
import {
  KansokuError,
  type MetricQuery,
  type MetricResult,
  type RangePresetId,
  rangePresets,
} from "@kansoku-ui/api"
import { ErrorState, MetricChart } from "@kansoku-ui/charts"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useQueries, useQuery } from "@tanstack/react-query"
import { useNavigate } from "@tanstack/react-router"
import { useCallback, useMemo } from "react"

import { type SelectOption, SimpleSelect } from "@/features/explore/simple-select"
import type { Period } from "@/features/reports/search"
import { useConnection } from "@/lib/connection"
import { formatDateRange, formatNumber } from "@/lib/format"
import { teamMetricQuery } from "@/lib/queries"

import {
  measureQuery,
  TEAM_MEASURE_LABELS,
  TEAM_MEASURES,
  type TeamMeasure,
  type TeamsSearch,
  totalOf,
} from "./search"

/** Changes the page's search and keeps everything else in it. */
export function useTeamsNavigate() {
  const navigate = useNavigate()
  return useCallback(
    (update: (search: TeamsSearch) => TeamsSearch) =>
      void navigate({ to: ".", search: (previous: TeamsSearch) => update(previous) } as never),
    [navigate],
  )
}

const PRESETS: ReadonlySet<RangePresetId> = new Set([
  "last-7-days",
  "last-14-days",
  "last-30-days",
  "last-90-days",
  "last-month",
])
const CUSTOM = "custom"

export function PeriodSelect({ today, period }: { today: CalendarDate; period: Period }) {
  const navigate = useTeamsNavigate()
  const choices = useMemo(
    () =>
      rangePresets
        .filter((preset) => PRESETS.has(preset.id))
        .map((preset) => ({ ...preset, period: preset.range(today, true) })),
    [today],
  )
  const selected = choices.find(
    (preset) =>
      preset.period.from.compare(period.from) === 0 && preset.period.to.compare(period.to) === 0,
  )
  const options: SelectOption[] = choices.map((preset) => ({ id: preset.id, label: preset.label }))
  if (!selected) {
    options.push({
      id: CUSTOM,
      label: `Custom: ${formatDateRange(period.from, period.to)}`,
      disabled: true,
    })
  }
  return (
    <SimpleSelect
      label="Period"
      value={selected?.id ?? CUSTOM}
      options={options}
      className="w-auto min-w-44"
      testId="teams-period"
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
  )
}

export function MeasureSelect({ value }: { value: TeamMeasure }) {
  const navigate = useTeamsNavigate()
  return (
    <SimpleSelect
      label="Measure"
      value={value}
      options={TEAM_MEASURES.map((id) => ({ id, label: TEAM_MEASURE_LABELS[id] }))}
      className="w-auto min-w-40"
      testId="teams-measure"
      onChange={(id) =>
        navigate((search) => ({
          ...search,
          measure: id === "sessions" ? undefined : (id as TeamMeasure),
        }))
      }
    />
  )
}

/** The answer kansoku cannot give exactly for a team, said in words (ADR-15). */
export const isTeamUnavailable = (error: unknown): error is KansokuError =>
  error instanceof KansokuError && error.code === "team_unavailable"

/** One measure of one team for the whole period, as a table cell. */
export function TeamFigure({
  teamId,
  measure,
  period,
}: {
  teamId: string
  measure: TeamMeasure
  period: Period
}) {
  const { active } = useConnection()
  const answer = useQuery(teamMetricQuery(active.id, measureQuery(measure, period), teamId))
  if (answer.error) {
    return (
      <span
        className="text-xs text-muted-foreground"
        title={answer.error instanceof KansokuError ? answer.error.detail : undefined}
        data-testid="team-figure-unavailable"
      >
        {isTeamUnavailable(answer.error) ? "Not available" : "Error"}
      </span>
    )
  }
  if (!answer.data) return <Skeleton className="h-4 w-12" />
  return (
    <span className="tabular-nums" data-testid={`team-figure-${measure}`}>
      {formatNumber(totalOf(answer.data.points), { compact: false })}
    </span>
  )
}

/** Each team's daily figure for one measure, as one line per team: separate exact answers. */
export function TeamsComparison({
  teams,
  measure,
  period,
}: {
  teams: readonly { id: string; displayName: string }[]
  measure: TeamMeasure
  period: Period
}) {
  const { active } = useConnection()
  const query: MetricQuery = measureQuery(measure, period, "day")
  const answers = useQueries({
    queries: teams.map((team) => teamMetricQuery(active.id, query, team.id)),
  })
  if (answers.some((answer) => answer.isPending)) return <Skeleton className="h-60 w-full" />
  const failed = answers.find((answer) => answer.error && !isTeamUnavailable(answer.error))
  if (failed) return <ErrorState error={failed.error} />
  const result: MetricResult = {
    metric: TEAM_MEASURE_LABELS[measure],
    points: answers.flatMap((answer, index) =>
      (answer.data?.points ?? []).map((point) => ({
        ...point,
        group: { team: teams[index]?.displayName ?? "" },
      })),
    ),
  }
  const skipped = teams.filter((_, index) => isTeamUnavailable(answers[index]?.error))
  return (
    <div className="flex flex-col gap-2" data-testid="teams-comparison">
      {result.points.length === 0 ? (
        <p className="text-sm text-muted-foreground">No activity in this period.</p>
      ) : (
        <MetricChart
          kind="line"
          grain="day"
          height={240}
          result={result}
          options={{
            valueKind: "count",
            ariaLabel: `${TEAM_MEASURE_LABELS[measure]} per day by team`,
          }}
        />
      )}
      {skipped.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          Not shown, because they cannot be selected exactly:{" "}
          {skipped.map((team) => team.displayName).join(", ")}.
        </p>
      ) : null}
    </div>
  )
}
