import type { Dimension, MetricQuery, MetricResult } from "@kansoku-ui/api"
import { todayUtc } from "@kansoku-ui/api"
import {
  COHORT_PART_KEY,
  ErrorState,
  MetricChart,
  reduceResult,
  type ChartKind,
} from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useQuery } from "@tanstack/react-query"
import { CompassIcon } from "lucide-react"
import { type ReactNode, useMemo, useState } from "react"

import {
  DimensionPicker,
  type PartQuery,
  useMetricResult,
  useMetricResults,
} from "@/features/explore"
import { useOpenInExplorer } from "@/features/overview/open-in-explorer"
import { useConnection } from "@/lib/connection"
import { formatDay, formatNumber } from "@/lib/format"
import { cohortsQuery } from "@/lib/queries"

import { activeMembersQuery, compositionQuery, overlapQuery, overlapShare } from "./cohort-queries"

const CHART_HEIGHT = 220
const MAX_OVERLAPS = 7
const ALLOWED_NAMESPACES = ["builtin", "user", "org"] as const
const DEFAULT_DIMENSION: Dimension = "country_code"
const PAGE = { first: 100 }

function ProfileCard({
  id,
  title,
  to,
  query,
  kind,
  children,
}: {
  id: string
  title: string
  to: string
  query?: MetricQuery
  kind: ChartKind
  children: ReactNode
}) {
  const open = useOpenInExplorer()
  return (
    <Card data-testid={`profile-${id}`} className="min-w-0">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-sm">{title}</CardTitle>
        {query ? (
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label={`Open ${title} in explorer`}
            onPress={() => open(query, kind, title)}
          >
            <CompassIcon />
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {children}
        {/* Membership is evaluated once per request, anchored on its end (kansoku ADR-19). */}
        <p className="text-xs text-muted-foreground">Members as of {formatDay(to)}.</p>
      </CardContent>
    </Card>
  )
}

function Answer({
  error,
  result,
  children,
}: {
  error: unknown
  result: MetricResult | undefined
  children: (result: MetricResult) => ReactNode
}) {
  if (error) return <ErrorState error={error} />
  if (!result) return <Skeleton className="h-56 w-full" />
  return children(result)
}

function ActiveMembers({ id, range }: { id: string; range: { from: string; to: string } }) {
  const query = useMemo(() => activeMembersQuery(id, range), [id, range])
  const { answer } = useMetricResult(query)
  const average = useMemo(
    () => (answer.data ? reduceResult(answer.data, "average").points[0]?.value : undefined),
    [answer.data],
  )
  return (
    <ProfileCard id="active" title="Active members" to={range.to} query={query} kind="line">
      <Answer error={answer.error} result={answer.data}>
        {(result) => (
          <>
            <p className="text-sm font-medium" data-testid="profile-active-headline">
              {average === undefined ? "—" : formatNumber(Math.round(average))} daily average
            </p>
            <MetricChart
              result={result}
              kind="line"
              grain="day"
              query={query}
              height={CHART_HEIGHT}
              options={{ ariaLabel: "Active members by day" }}
            />
          </>
        )}
      </Answer>
    </ProfileCard>
  )
}

function Composition({ id, to }: { id: string; to: string }) {
  const [dimension, setDimension] = useState<Dimension>(DEFAULT_DIMENSION)
  const query = useMemo(() => compositionQuery(id, dimension, to), [id, dimension, to])
  const { answer } = useMetricResult(query)
  const result = useMemo(
    () => (answer.data ? reduceResult(answer.data, "last") : undefined),
    [answer.data],
  )
  const title = `Members active in the last 30 days, by ${dimension}`
  return (
    <ProfileCard id="composition" title={title} to={to} query={query} kind="column">
      <DimensionPicker
        label="Divide by"
        value={dimension}
        selectedEvents={[]}
        allowedNamespaces={ALLOWED_NAMESPACES}
        onChange={(next) => {
          if (next) setDimension(next as Dimension)
        }}
      />
      <Answer error={answer.error} result={result}>
        {(reduced) => (
          <MetricChart
            result={reduced}
            kind="bar"
            height={CHART_HEIGHT}
            options={{ dataLabels: true, ariaLabel: title }}
          />
        )}
      </Answer>
    </ProfileCard>
  )
}

function Overlap({ id, to }: { id: string; to: string }) {
  const { active } = useConnection()
  const { data, isPending, error } = useQuery(cohortsQuery(active.id, PAGE))
  const others = useMemo(
    () =>
      (data?.edges ?? [])
        .map((edge) => edge.node)
        .filter((cohort) => cohort.id !== id)
        .toSorted((left, right) => left.definition.name.localeCompare(right.definition.name)),
    [data, id],
  )
  const shown = useMemo(() => others.slice(0, MAX_OVERLAPS), [others])
  const parts = useMemo(
    (): PartQuery[] =>
      shown.map((other) => ({
        id: other.id,
        label: other.definition.name,
        query: overlapQuery(id, other.id, to),
        valueKind: "ratio",
        reduction: "last",
      })),
    [shown, id, to],
  )
  const { parts: answers } = useMetricResults(parts)
  const failed = answers.filter((answer) => answer.error)
  const loading = answers.some((answer) => !answer.result && !answer.error)
  const result = useMemo((): MetricResult => {
    const points = answers.flatMap((answer) => {
      const share = answer.result ? overlapShare(answer.result, answer.part.id) : null
      return share === null
        ? []
        : [{ bucket: null, group: { [COHORT_PART_KEY]: answer.part.label }, value: share }]
    })
    return { metric: "cohort_overlap", points }
  }, [answers])
  return (
    <ProfileCard id="overlap" title="Share of these members also in…" to={to} kind="bar">
      {error ? <ErrorState error={error} /> : null}
      {!error && !isPending && others.length === 0 ? (
        <p className="text-sm text-muted-foreground">There are no other cohorts to compare with.</p>
      ) : null}
      {isPending || loading ? <Skeleton className="h-56 w-full" /> : null}
      {!loading && result.points.length > 0 ? (
        <MetricChart
          result={result}
          kind="bar"
          height={CHART_HEIGHT}
          options={{
            valueKind: "ratio",
            dataLabels: true,
            topN: null,
            ariaLabel: "Share of these members also in other cohorts",
          }}
        />
      ) : null}
      {failed.length > 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="profile-overlap-failed">
          Could not read {failed.map((answer) => answer.part.label).join(", ")}.
        </p>
      ) : null}
      {others.length > MAX_OVERLAPS ? (
        <p className="text-xs text-muted-foreground">
          Showing the first {MAX_OVERLAPS} cohorts by name.
        </p>
      ) : null}
    </ProfileCard>
  )
}

/** Who the cohort's members are, over the range the page's one control sets. */
export function CohortProfile({ id, range }: { id: string; range: { from: string; to: string } }) {
  // `/metrics/users` observes closed days only, whatever the members list was asked for.
  const today = todayUtc().toString()
  const to = range.to > today ? today : range.to
  const closed = useMemo(() => ({ from: range.from, to }), [range.from, to])
  return (
    <section className="flex flex-col gap-3" aria-labelledby="profile-heading">
      <h2 id="profile-heading" className="text-sm font-medium">
        Profile
      </h2>
      <div className="grid gap-4 lg:grid-cols-3" data-testid="cohort-profile">
        <ActiveMembers id={id} range={closed} />
        <Composition id={id} to={to} />
        <Overlap id={id} to={to} />
      </div>
    </section>
  )
}
