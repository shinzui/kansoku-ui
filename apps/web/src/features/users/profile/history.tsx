import type { CalendarDate } from "@internationalized/date"
import type { UserEvent, UserProfile } from "@kansoku-ui/api"
import { ErrorState } from "@kansoku-ui/charts"
import { Badge } from "@kansoku-ui/ui/components/badge"
import { Button } from "@kansoku-ui/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { Popover, PopoverDialog, PopoverTrigger } from "@kansoku-ui/ui/components/popover"
import { Skeleton } from "@kansoku-ui/ui/components/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kansoku-ui/ui/components/table"
import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { useMemo } from "react"

import { EventPicker } from "@/features/explore/event-picker"
import { SimpleSelect } from "@/features/explore/simple-select"
import { useConnection } from "@/lib/connection"
import { formatInstant, formatNumber, formatRelativeTime } from "@/lib/format"
import { links } from "@/lib/links"
import { userEventsQuery } from "@/lib/queries"
import { PageControls, pageFromSearch, type RelaySearch } from "@/lib/relay"

import { describeProperties } from "./describe"
import {
  formatEventNames,
  HISTORY_PAGE_SIZE,
  HISTORY_PERIOD_LABELS,
  HISTORY_PERIODS,
  type HistoryPeriod,
  historyRange,
  MAX_HISTORY_EVENTS,
  parseEventNames,
  type ProfileSearch,
  withoutHistoryPage,
} from "./search"

/** Properties longer than this open in a popover rather than overflowing the row. */
const PROPERTIES_INLINE = 64

function useProfileNavigate() {
  const navigate = useNavigate()
  return (update: (search: ProfileSearch) => ProfileSearch) =>
    void navigate({ to: ".", search: (previous: ProfileSearch) => update(previous) } as never)
}

function EventFilter({ selected }: { selected: readonly string[] }) {
  const navigate = useProfileNavigate()
  const label =
    selected.length === 0
      ? "All events"
      : selected.length === 1
        ? selected[0]
        : `${selected.length} events`
  return (
    <PopoverTrigger>
      <Button size="sm" variant="outline" data-testid="history-events-filter">
        Events: {label}
      </Button>
      <Popover placement="bottom start" className="w-80 max-w-[calc(100vw-2rem)]">
        <PopoverDialog aria-label="Filter the history by event" className="flex flex-col gap-2">
          <EventPicker
            multiple
            label={`Events (up to ${MAX_HISTORY_EVENTS})`}
            value={selected}
            onChange={(names) =>
              navigate((search) => ({
                ...withoutHistoryPage(search),
                events: formatEventNames(names.slice(0, MAX_HISTORY_EVENTS)),
              }))
            }
          />
          {selected.length > 0 ? (
            <Button
              size="xs"
              variant="ghost"
              className="self-start"
              onPress={() =>
                navigate((search) => ({ ...withoutHistoryPage(search), events: undefined }))
              }
            >
              Show all events
            </Button>
          ) : null}
        </PopoverDialog>
      </Popover>
    </PopoverTrigger>
  )
}

function PropertiesCell({ properties }: { properties: UserEvent["properties"] }) {
  const text = describeProperties(properties)
  if (text.length === 0) return <span className="text-muted-foreground">—</span>
  if (text.length <= PROPERTIES_INLINE) {
    return (
      <span className="block truncate" title={text}>
        {text}
      </span>
    )
  }
  const entries = Object.entries(properties)
  return (
    <PopoverTrigger>
      <Button
        size="xs"
        variant="ghost"
        className="h-auto max-w-80 justify-start truncate px-0 text-sm font-normal"
        data-testid="history-properties-more"
      >
        <span className="truncate">{text}</span>
      </Button>
      <Popover placement="bottom start" className="w-96 max-w-[calc(100vw-2rem)]">
        <PopoverDialog aria-label="Event properties">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            {entries.map(([key, value]) => (
              <div key={key} className="contents">
                <dt className="text-muted-foreground">{key}</dt>
                <dd className="break-all">{String(value)}</dd>
              </div>
            ))}
          </dl>
        </PopoverDialog>
      </Popover>
    </PopoverTrigger>
  )
}

type HistoryRow =
  | { kind: "session"; key: string; startedAt: string; count: number }
  | { kind: "event"; key: string; event: UserEvent; showHost: boolean }

/**
 * Rows with a divider above each run of one session; a run's start is its oldest row on this page,
 * since rows are newest first.
 */
function rowsOf(events: readonly UserEvent[]): HistoryRow[] {
  const rows: HistoryRow[] = []
  let index = 0
  while (index < events.length) {
    const session = events[index]?.sessionId ?? ""
    let end = index
    while (end + 1 < events.length && events[end + 1]?.sessionId === session) end += 1
    const oldest = events[end] as UserEvent
    if (session !== "") {
      rows.push({
        kind: "session",
        key: `session-${index}-${session}`,
        startedAt: oldest.occurredAt,
        count: end - index + 1,
      })
    }
    for (let at = index; at <= end; at += 1) {
      const event = events[at] as UserEvent
      const previous = at > index ? events[at - 1] : undefined
      rows.push({
        kind: "event",
        key: event.eventId,
        event,
        showHost: event.host !== null && previous?.host !== event.host,
      })
    }
    index = end + 1
  }
  return rows
}

function EventRow({ event, showHost }: { event: UserEvent; showHost: boolean }) {
  return (
    <TableRow
      id={event.eventId}
      data-testid="history-row"
      data-event={event.eventName}
      data-occurred={event.occurredAt}
    >
      <TableCell>
        <span title={formatRelativeTime(new Date(event.occurredAt))}>
          {formatInstant(event.occurredAt)}
        </span>
      </TableCell>
      <TableCell>
        <Link {...links.event(event.eventName)}>
          <Badge variant={event.isPageView ? "outline" : "secondary"}>{event.eventName}</Badge>
        </Link>
      </TableCell>
      <TableCell className="max-w-72 truncate">
        {event.path === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span title={`${event.host ?? ""}${event.path}`}>
            {showHost ? <span className="text-muted-foreground">{event.host}</span> : null}
            {event.path}
          </span>
        )}
      </TableCell>
      <TableCell className="max-w-96">
        <PropertiesCell properties={event.properties} />
      </TableCell>
    </TableRow>
  )
}

function SessionRow({ startedAt, count }: { startedAt: string; count: number }) {
  return (
    <TableRow data-testid="history-session" className="bg-muted/40 hover:bg-muted/40">
      <TableCell colSpan={4} className="py-1 text-xs text-muted-foreground">
        Session · started {formatInstant(startedAt)} · {count} {count === 1 ? "event" : "events"} on
        this page
      </TableCell>
    </TableRow>
  )
}

/** One user's resolved events newest first, with stitched pre-login events, grouped by session. */
export function EventHistory({
  userId,
  profile,
  search,
  today,
}: {
  userId: string
  profile: UserProfile
  search: ProfileSearch
  today: CalendarDate
}) {
  const { active } = useConnection()
  const navigate = useProfileNavigate()
  const names = useMemo(() => parseEventNames(search.events), [search.events])
  const range = useMemo(() => historyRange(search.period, today), [search.period, today])
  const page = useMemo(
    () => pageFromSearch({ ...search, first: search.first ?? HISTORY_PAGE_SIZE }),
    [search],
  )
  const history = useQuery(
    userEventsQuery(active.id, userId, {
      ...range,
      ...(names.length > 0 ? { eventNames: names } : {}),
      page,
    }),
  )
  const rows = useMemo(
    () => rowsOf(history.data?.edges.map((edge) => edge.node) ?? []),
    [history.data],
  )
  const shown = history.data?.edges.length ?? 0
  const filtered = names.length > 0 || range !== undefined
  const summary = filtered
    ? `${shown} ${shown === 1 ? "event" : "events"} on this page${names.length > 0 ? `, filtered by ${names.length} ${names.length === 1 ? "event" : "events"}` : ""}${range ? `, ${HISTORY_PERIOD_LABELS[search.period as HistoryPeriod].toLowerCase()}` : ""}`
    : `Showing ${shown} of ${formatNumber(profile.eventCount, { compact: false })} retained events`
  return (
    <Card data-testid="card-history" className="min-w-0">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-sm">Event history</CardTitle>
        <div className="flex flex-wrap items-end gap-2">
          <EventFilter selected={names} />
          <SimpleSelect
            label="Period"
            value={search.period ?? "all"}
            options={HISTORY_PERIODS.map((id) => ({ id, label: HISTORY_PERIOD_LABELS[id] }))}
            className="w-auto min-w-36"
            testId="history-period"
            onChange={(id) =>
              navigate((previous) => ({
                ...withoutHistoryPage(previous),
                period: id === "all" ? undefined : (id as HistoryPeriod),
              }))
            }
          />
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-xs text-muted-foreground" data-testid="history-summary">
          {history.data ? summary : " "}
        </p>
        {history.error ? <ErrorState error={history.error} /> : null}
        {history.isPending ? <Skeleton className="h-64 w-full" /> : null}
        {history.data && shown === 0 ? (
          <p className="text-sm text-muted-foreground" data-testid="history-empty">
            {filtered ? "No events match these filters." : "Kansoku holds no events for this user."}
          </p>
        ) : null}
        {history.data && shown > 0 ? (
          <>
            <Table aria-label={`Events of ${userId}`} data-testid="history-table">
              <TableHeader>
                <TableHead id="time" isRowHeader>
                  Time
                </TableHead>
                <TableHead id="event">Event</TableHead>
                <TableHead id="page">Page</TableHead>
                <TableHead id="properties">Properties</TableHead>
              </TableHeader>
              <TableBody>
                {rows.map((row) =>
                  row.kind === "session" ? (
                    <SessionRow key={row.key} startedAt={row.startedAt} count={row.count} />
                  ) : (
                    <EventRow key={row.key} event={row.event} showHost={row.showHost} />
                  ),
                )}
              </TableBody>
            </Table>
            <PageControls
              pageInfo={history.data.pageInfo}
              size={HISTORY_PAGE_SIZE}
              onPage={(next: RelaySearch) =>
                navigate((previous) => ({ ...withoutHistoryPage(previous), ...next }))
              }
            />
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}
