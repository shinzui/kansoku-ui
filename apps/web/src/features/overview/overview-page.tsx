import { type CalendarDate } from "@internationalized/date"
import { ErrorState, MetricChart, StatTile } from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import { useQuery } from "@tanstack/react-query"
import { CompassIcon } from "lucide-react"
import { useMemo } from "react"

import { useConnection } from "@/lib/connection"
import { formatDateRange } from "@/lib/format"
import { metricQuery } from "@/lib/queries"
import { RightSidebarContent } from "@/shell/right-sidebar"

import { useOpenInExplorer } from "./open-in-explorer"
import {
  OVERVIEW_PANELS,
  OVERVIEW_TILES,
  type OverviewPanel,
  type OverviewTile,
  overviewRange,
  type Period,
} from "./queries"

function OpenButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Button
      size="icon-xs"
      variant="ghost"
      aria-label={`Open ${label} in explorer`}
      onPress={onPress}
    >
      <CompassIcon />
    </Button>
  )
}

/**
 * A headline tile. The current period's answer arrives with the HTML; a failing tile shows its own
 * problem in the same footprint, and the others still render.
 */
function Tile({
  tile,
  current,
  previous,
}: {
  tile: OverviewTile
  current: Period
  previous: Period
}) {
  const { active } = useConnection()
  const open = useOpenInExplorer()
  const query = useMemo(() => tile.query(current), [tile, current])
  const earlier = useMemo(() => tile.query(previous), [tile, previous])
  const answer = useQuery(metricQuery(active.id, query))
  const prior = useQuery(metricQuery(active.id, earlier))
  return (
    <div className="relative min-w-0" data-testid={`tile-${tile.id}`}>
      {answer.error ? (
        <Card size="sm">
          <CardContent className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">{tile.title}</span>
            <ErrorState error={answer.error} />
          </CardContent>
        </Card>
      ) : answer.data ? (
        <StatTile
          result={answer.data}
          title={tile.title}
          options={{
            valueKind: tile.valueKind,
            statAggregate: tile.aggregate,
            ariaLabel: `${tile.title} trend`,
            ...(prior.data
              ? { comparison: { result: prior.data, label: "previous 30 days" } }
              : {}),
          }}
        />
      ) : (
        <Skeleton className="h-32 w-full" />
      )}
      <div className="absolute top-2 right-2">
        <OpenButton label={tile.title} onPress={() => open(query, "line", tile.title)} />
      </div>
    </div>
  )
}

function Panel({ panel, current }: { panel: OverviewPanel; current: Period }) {
  const { active } = useConnection()
  const open = useOpenInExplorer()
  const query = useMemo(() => panel.query(current), [panel, current])
  const answer = useQuery(metricQuery(active.id, query))
  const result = useMemo(
    () => (answer.data && panel.present ? panel.present(answer.data) : answer.data),
    [answer.data, panel],
  )
  return (
    <Card data-testid={`panel-${panel.id}`} className="min-w-0">
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="text-sm">{panel.title}</CardTitle>
        <OpenButton
          label={panel.title}
          onPress={() => open(query, panel.present ? "column-stacked" : panel.kind, panel.title)}
        />
      </CardHeader>
      <CardContent>
        {answer.error ? (
          <ErrorState error={answer.error} />
        ) : result ? (
          <MetricChart
            result={result}
            kind={panel.kind}
            grain="day"
            height={260}
            options={{ topN: 8, ariaLabel: panel.title }}
          />
        ) : (
          <Skeleton className="h-64 w-full" />
        )}
      </CardContent>
    </Card>
  )
}

/** The headline numbers and three panels for the active connection. */
export function OverviewPage({ today }: { today: CalendarDate }) {
  const { active } = useConnection()
  const { current, previous } = useMemo(() => overviewRange(today), [today])
  const range = formatDateRange(current.from, current.to)
  return (
    <div className="flex flex-col gap-4 p-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold">Overview</h1>
        <p className="text-sm text-muted-foreground" data-testid="overview-range">
          {active.name} · {range}
        </p>
      </header>
      <section
        aria-label="Headline numbers"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        {OVERVIEW_TILES.map((tile) => (
          <Tile key={tile.id} tile={tile} current={current} previous={previous} />
        ))}
      </section>
      <section aria-label="Panels" className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        {OVERVIEW_PANELS.map((panel) => (
          <Panel key={panel.id} panel={panel} current={current} />
        ))}
      </section>
      <RightSidebarContent>
        <div className="flex flex-col gap-2 text-sm" data-testid="overview-explanation">
          <p>
            Every number covers the last thirty complete UTC days, {range}, against the thirty days
            before.
          </p>
          <p className="text-muted-foreground">
            Open any tile or panel in the explorer to change its range, grouping, or filters.
          </p>
        </div>
      </RightSidebarContent>
    </div>
  )
}
