import type { CalendarDate } from "@internationalized/date"
import {
  type MetricQuery,
  type MetricResult,
  type RangePresetId,
  rangePresets,
  WHOLE_RANGE,
} from "@kansoku-ui/api"
import { ErrorState, METRIC_PART_KEY, RankedTable, StatTile } from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useQuery } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import { XIcon } from "lucide-react"
import { useCallback, useMemo } from "react"

import { type SelectOption, SimpleSelect } from "@/features/explore/simple-select"
import type { Period, ResolvedPeriod } from "@/features/reports/search"
import { useConnection } from "@/lib/connection"
import { formatDateRange, formatNumber, formatPercent } from "@/lib/format"
import { links } from "@/lib/links"
import { metricQuery, userCountsQuery } from "@/lib/queries"

import { useUsersNavigate } from "./navigate"
import {
  formatTraits,
  hasDirectoryFilters,
  NUMERIC_TRAITS,
  parseTraits,
  resolveUsersPeriod,
  sameTraitFilter,
  type TraitFilter,
  toFilterGroups,
  toggleTrait,
  traitFilterLabel,
  traitValueLabel,
  traitValueOf,
  USER_TRAIT_LABELS,
  USER_TRAITS,
  type UsersSearch,
  type UserTrait,
  withoutPage,
} from "./search"
import { UsersTable } from "./users-table"

const PRESETS: ReadonlySet<RangePresetId> = new Set([
  "last-7-days",
  "last-14-days",
  "last-30-days",
  "last-90-days",
  "last-month",
])
const CUSTOM = "custom"

/** Active users over the whole period, under `filters`: one exact answer, never a sum of days. */
function activeUsersQuery(period: Period, traits: readonly TraitFilter[], except?: UserTrait) {
  return {
    route: "users",
    from: period.from,
    to: period.to,
    timeGrain: WHOLE_RANGE,
    filters: toFilterGroups(traits, except),
  } satisfies MetricQuery
}

function periodNotice(period: ResolvedPeriod): string | undefined {
  if (period.notice === "invalid") {
    return "The period in this link is not a range of complete UTC days, so the page shows the last 30 complete days."
  }
  if (period.notice === "clamped") {
    return "The period in this link was shortened to complete UTC days, at most 366 of them."
  }
}

function PeriodSelect({ today, period }: { today: CalendarDate; period: Period }) {
  const navigate = useUsersNavigate()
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
      testId="users-period"
      onChange={(id) => {
        const preset = choices.find((candidate) => candidate.id === id)
        if (!preset) return
        navigate((search) => ({
          ...withoutPage(search),
          from: preset.period.from.toString(),
          to: preset.period.to.toString(),
        }))
      }}
    />
  )
}

function TraitChips({ traits }: { traits: readonly TraitFilter[] }) {
  const navigate = useUsersNavigate()
  if (traits.length === 0) return null
  return (
    <div className="flex flex-wrap items-center gap-2">
      <ul aria-label="User filters" className="flex flex-wrap items-center gap-2">
        {traits.map((filter) => {
          const label = traitFilterLabel(filter)
          return (
            <li
              key={label}
              data-testid="users-filter-chip"
              className="flex h-7 items-center gap-1 rounded-md border border-border bg-muted/40 pr-0.5 pl-2 text-xs"
            >
              <span>{label}</span>
              <Button
                size="icon-xs"
                variant="ghost"
                aria-label={`Remove ${label} filter`}
                onPress={() =>
                  navigate((search) => ({
                    ...withoutPage(search),
                    traits: formatTraits(toggleTrait(traits, filter)),
                  }))
                }
              >
                <XIcon />
              </Button>
            </li>
          )
        })}
      </ul>
      <Button
        size="xs"
        variant="ghost"
        onPress={() => navigate((search) => ({ ...withoutPage(search), traits: undefined }))}
      >
        Clear filters
      </Button>
    </div>
  )
}

function ActiveUsersTile({
  period,
  traits,
}: {
  period: ResolvedPeriod
  traits: readonly TraitFilter[]
}) {
  const { active } = useConnection()
  const current = useQuery(metricQuery(active.id, activeUsersQuery(period.current, traits)))
  const previous = useQuery({
    ...metricQuery(active.id, activeUsersQuery(period.previous, traits)),
    enabled: period.canCompare,
  })
  return (
    <div data-testid="tile-active-users" className="min-w-0">
      {current.error ? (
        <Card size="sm">
          <CardContent>
            <ErrorState error={current.error} />
          </CardContent>
        </Card>
      ) : current.data ? (
        <StatTile
          result={current.data}
          title="Active users"
          caption={
            traits.length > 0
              ? "People with any event in the period who match the filters"
              : "People with any event in the period"
          }
          options={{
            valueKind: "count",
            ariaLabel: "Active users",
            ...(previous.data && !previous.error
              ? { comparison: { result: previous.data, label: "previous period" } }
              : {}),
          }}
        />
      ) : (
        <Skeleton className="h-24 w-full" />
      )}
    </div>
  )
}

function CountTile({
  testId,
  title,
  value,
  caption,
  children,
}: {
  testId: string
  title: string
  value: string
  caption: string
  children?: React.ReactNode
}) {
  return (
    <Card size="sm" data-testid={testId} className="min-w-0">
      <CardContent className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">{title}</span>
        <span className="text-2xl font-semibold" data-testid="count-value">
          {value}
        </span>
        {children}
        <span className="text-xs text-muted-foreground" data-testid="count-caption">
          {caption}
        </span>
      </CardContent>
    </Card>
  )
}

/**
 * kansoku's exact identified and anonymous-only subjects for the period (`/users/activity-counts`).
 * They take no filters, since anonymous visitors have no traits, so with filters on they say they
 * are for the whole period rather than mixing filtered and unfiltered figures (ADR-9's principle).
 */
function IdentityTiles({ period, filtered }: { period: Period; filtered: boolean }) {
  const { active } = useConnection()
  const range = useMemo(
    () => ({ from: period.from.toString(), to: period.to.toString() }),
    [period],
  )
  const counts = useQuery(userCountsQuery(active.id, range))
  if (counts.error) {
    return (
      <Card
        size="sm"
        className="min-w-0 sm:col-span-2 lg:col-span-3"
        data-testid="tile-counts-error"
      >
        <CardContent>
          <ErrorState error={counts.error} />
        </CardContent>
      </Card>
    )
  }
  if (!counts.data) {
    return (
      <>
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </>
    )
  }
  const { identified, anonymous } = counts.data
  const total = identified + anonymous
  const share = total > 0 ? identified / total : null
  const scope = filtered ? "Whole period, before filters" : null
  return (
    <>
      <CountTile
        testId="tile-identified"
        title="Identified users"
        value={formatNumber(identified)}
        caption={scope ?? "Signed in at least once"}
      />
      <CountTile
        testId="tile-anonymous"
        title="Anonymous visitors"
        value={formatNumber(anonymous)}
        caption={scope ?? "Never identified"}
      />
      <CountTile
        testId="tile-identified-share"
        title="Identified share"
        value={share === null ? "—" : formatPercent(share)}
        caption={scope ?? "Of everyone active, from kansoku's activity counts"}
      >
        {share === null ? null : (
          <div
            role="meter"
            aria-label="Identified share"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(share * 100)}
            className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
          >
            <div className="h-full rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
          </div>
        )}
      </CountTile>
    </>
  )
}

const compareNumeric = (left: string | null, right: string | null) => {
  if (left === null || right === null) return left === right ? 0 : left === null ? 1 : -1
  return Number(left) - Number(right)
}

function TraitBreakdown({
  trait,
  period,
  traits,
  search,
}: {
  trait: UserTrait
  period: Period
  traits: readonly TraitFilter[]
  search: UsersSearch
}) {
  const { active } = useConnection()
  const router = useRouter()
  const label = USER_TRAIT_LABELS[trait]
  const dimension = `user:${trait}` as const
  const query = useMemo(
    (): MetricQuery => ({ ...activeUsersQuery(period, traits, trait), groupBy: [dimension] }),
    [period, traits, trait, dimension],
  )
  const answer = useQuery(metricQuery(active.id, query))
  const columns = useMemo(() => [{ label: "Users", valueKind: "count" as const }], [])
  const filterOf = useCallback(
    (value: string | null): TraitFilter => ({ trait, value: traitValueOf(trait, value) }),
    [trait],
  )
  const rowHref = useCallback(
    (value: string | null) =>
      router.buildLocation(
        links.users({
          ...withoutPage(search),
          traits: formatTraits(toggleTrait(traits, filterOf(value))),
        }) as never,
      ).href,
    [router, search, traits, filterOf],
  )
  const isSelected = useCallback(
    (value: string | null) => traits.some((filter) => sameTraitFilter(filter, filterOf(value))),
    [traits, filterOf],
  )
  // `RankedTable` reads one column, named for the part; kansoku's answer has none, so name it.
  const result = useMemo(
    (): MetricResult | null =>
      answer.data
        ? {
            ...answer.data,
            points: answer.data.points.map((point) => ({
              ...point,
              group: { ...point.group, [METRIC_PART_KEY]: "Users" },
            })),
          }
        : null,
    [answer.data],
  )
  const empty =
    result !== null &&
    (result.points.length === 0 ||
      result.points.every((point) => (point.group[dimension] ?? null) === null))

  return (
    <Card data-testid={`trait-${trait}`} className="min-w-0">
      <CardHeader>
        <CardTitle className="text-sm">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        {answer.error ? (
          <ErrorState error={answer.error} />
        ) : empty ? (
          <p className="text-sm text-muted-foreground" data-testid="trait-empty">
            No active users have this trait set.
          </p>
        ) : result ? (
          <RankedTable
            result={result}
            dimension={dimension}
            columns={columns}
            valueHeader="Value"
            valueLabel={(value) => traitValueLabel(value)}
            ariaLabel={`Active users by ${label.toLowerCase()}`}
            rowHref={rowHref}
            isSelected={isSelected}
            {...(NUMERIC_TRAITS.has(trait) ? { rowOrder: compareNumeric } : {})}
          />
        ) : (
          <Skeleton className="h-40 w-full" />
        )}
      </CardContent>
    </Card>
  )
}

/** The Users directory: who the identified users are, for a period of complete UTC days. */
export function UsersPage({ today, search }: { today: CalendarDate; search: UsersSearch }) {
  const { active } = useConnection()
  const period = useMemo(() => resolveUsersPeriod(search, today), [search, today])
  const traits = useMemo(() => parseTraits(search.traits), [search.traits])
  const notice = periodNotice(period)
  return (
    <div className="flex flex-col gap-4 p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-lg font-semibold">Users</h1>
          <p className="text-sm text-muted-foreground">
            Identified users and how much of your traffic is still anonymous.
          </p>
          <p className="text-xs text-muted-foreground" data-testid="users-range">
            {active.name} · {formatDateRange(period.current.from, period.current.to)}
          </p>
          {notice ? (
            <p className="text-xs text-muted-foreground" data-testid="users-notice">
              {notice}
            </p>
          ) : null}
        </div>
        <PeriodSelect today={today} period={period.current} />
      </header>
      <TraitChips traits={traits} />
      <section
        aria-label="Headline figures"
        data-testid="users-tiles"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <ActiveUsersTile period={period} traits={traits} />
        <IdentityTiles period={period.current} filtered={hasDirectoryFilters(search, traits)} />
      </section>
      <section
        aria-labelledby="traits-heading"
        data-testid="panel-traits"
        className="flex flex-col gap-3"
      >
        <div className="flex flex-col gap-0.5">
          <h2 id="traits-heading" className="text-sm font-medium">
            Who they are
          </h2>
          <p className="text-xs text-muted-foreground" data-testid="traits-caption">
            Active users in the period by their current traits. Traits are current values, so a user
            on pro today counts as pro for the whole period. Choose a value to filter the page.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {USER_TRAITS.map((trait) => (
            <TraitBreakdown
              key={trait}
              trait={trait}
              period={period.current}
              traits={traits}
              search={search}
            />
          ))}
        </div>
      </section>
      <UsersTable search={search} period={period.current} traits={traits} />
    </div>
  )
}
