import type { CalendarDate } from "@internationalized/date"
import type { UserEvent, UserHost, UserProfile } from "@kansoku-ui/api"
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
import { Tooltip, TooltipTrigger } from "@kansoku-ui/ui/components/tooltip"
import { type UseQueryResult, useQuery } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { CheckIcon } from "lucide-react"
import { useMemo } from "react"

import { EventPicker } from "@/features/explore/event-picker"
import { SimpleSelect } from "@/features/explore/simple-select"
import { useConnection } from "@/lib/connection"
import { formatInstant, formatNumber, formatRelativeTime } from "@/lib/format"
import { links } from "@/lib/links"
import { userEventsQuery, userHostsQuery } from "@/lib/queries"
import { PageControls, pageFromSearch, type RelaySearch } from "@/lib/relay"

import { usePersonName } from "../people"
import {
  describeHistorySummary,
  describeProperties,
  historyTotal,
  siteListUnavailableReason,
  siteListUnsupported,
} from "./describe"
import {
  formatEventNames,
  formatSites,
  HISTORY_PAGE_SIZE,
  HISTORY_PERIOD_LABELS,
  HISTORY_PERIODS,
  type HistoryPeriod,
  historyRange,
  MAX_HISTORY_EVENTS,
  MAX_HISTORY_SITES,
  parseEventNames,
  parseSites,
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

/** A site row: a listed host, or a selected host the current selection left without events. */
interface SiteOption {
  host: string
  eventCount: number
  lastSeenAt: string | null
}

function siteOptions(hosts: readonly UserHost[], selected: readonly string[]): SiteOption[] {
  const listed = hosts.flatMap((entry) =>
    entry.host === null
      ? []
      : [{ host: entry.host, eventCount: entry.eventCount, lastSeenAt: entry.lastSeenAt }],
  )
  const missing = selected
    .filter((host) => !listed.some((entry) => entry.host === host))
    .map((host) => ({ host, eventCount: 0, lastSeenAt: null }))
  return [...listed, ...missing]
}

function siteLabel(selected: readonly string[]): string {
  if (selected.length === 0) return "Site: All sites"
  if (selected.length === 1) return `Site: ${selected[0]}`
  return `Sites: ${selected.length} sites`
}

/**
 * The history's site selection, chosen from kansoku's site list for the same range and event
 * names. Events without a site cannot be selected (kansoku's host term never matches them), so
 * they are a note that keeps the list adding up to the unfiltered total.
 */
function SiteFilter({
  selected,
  hosts,
}: {
  selected: readonly string[]
  hosts: UseQueryResult<UserHost[], Error>
}) {
  const navigate = useProfileNavigate()
  const choose = (next: readonly string[]) =>
    navigate((search) => ({
      ...withoutHistoryPage(search),
      sites: formatSites(next.slice(0, MAX_HISTORY_SITES)),
    }))
  const label = siteLabel(selected)
  if (hosts.error) {
    const reason = siteListUnavailableReason(hosts.error)
    return (
      <TooltipTrigger>
        <span
          tabIndex={0}
          className="inline-flex"
          title={reason}
          data-testid="history-sites-unavailable"
        >
          <Button
            size="sm"
            variant="outline"
            isDisabled
            aria-describedby="history-sites-reason"
            data-testid="history-sites-filter"
          >
            {label}
          </Button>
          <span id="history-sites-reason" className="sr-only">
            {reason}
          </span>
        </span>
        <Tooltip>{reason}</Tooltip>
      </TooltipTrigger>
    )
  }
  const options = hosts.data ? siteOptions(hosts.data, selected) : []
  const unsited = hosts.data?.find((entry) => entry.host === null)
  const full = selected.length >= MAX_HISTORY_SITES
  return (
    <PopoverTrigger>
      <Button size="sm" variant="outline" data-testid="history-sites-filter">
        {label}
      </Button>
      <Popover placement="bottom start" className="w-96 max-w-[calc(100vw-2rem)]">
        <PopoverDialog
          aria-label="Filter the history by site"
          className="flex flex-col gap-2"
          data-testid="history-sites"
        >
          <p className="text-xs font-medium">Sites (up to {MAX_HISTORY_SITES})</p>
          {hosts.isPending ? <Skeleton className="h-24 w-full" /> : null}
          {hosts.data ? (
            <ul
              className="flex max-h-64 flex-col overflow-auto rounded-md border"
              aria-label="Sites list"
            >
              {options.map((option) => {
                const isSelected = selected.includes(option.host)
                const disabled = full && !isSelected
                return (
                  <li key={option.host}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      disabled={disabled}
                      data-testid="history-site"
                      data-host={option.host}
                      data-count={option.eventCount}
                      onClick={() =>
                        choose(
                          isSelected
                            ? selected.filter((host) => host !== option.host)
                            : [...selected, option.host],
                        )
                      }
                      className={cn(
                        "flex w-full items-start gap-2 px-2 py-1.5 text-left text-xs outline-none hover:bg-muted focus-visible:bg-muted disabled:cursor-not-allowed disabled:opacity-50",
                        isSelected && "bg-accent font-medium text-accent-foreground",
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          "mt-0.5 flex size-3.5 shrink-0 items-center justify-center rounded-sm border",
                          isSelected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-input",
                        )}
                      >
                        {isSelected ? <CheckIcon className="size-3" /> : null}
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="break-all">{option.host}</span>
                        <span className="font-normal text-muted-foreground">
                          {option.lastSeenAt === null ? (
                            "No events in this selection"
                          ) : (
                            <span title={formatInstant(option.lastSeenAt)}>
                              Last seen {formatRelativeTime(new Date(option.lastSeenAt))}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums">
                        {formatNumber(option.eventCount, { compact: false })}
                      </span>
                    </button>
                  </li>
                )
              })}
              {options.length === 0 ? (
                <li className="px-2 py-1 text-xs text-muted-foreground">
                  No events on a site in this selection
                </li>
              ) : null}
            </ul>
          ) : null}
          {full ? (
            <p className="text-xs text-muted-foreground">
              At most {MAX_HISTORY_SITES} sites can be selected.
            </p>
          ) : null}
          {unsited ? (
            <p
              className="text-xs text-muted-foreground"
              data-testid="history-sites-unsited"
              data-count={unsited.eventCount}
            >
              {formatNumber(unsited.eventCount, { compact: false })}{" "}
              {unsited.eventCount === 1 ? "event" : "events"} without a site (server events) can't
              be filtered by site
            </p>
          ) : null}
          {selected.length > 0 ? (
            <Button size="xs" variant="ghost" className="self-start" onPress={() => choose([])}>
              Show all sites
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
      data-event-id={event.eventId}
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
  const name = usePersonName(userId)
  const names = useMemo(() => parseEventNames(search.events), [search.events])
  const sites = useMemo(() => parseSites(search.sites), [search.sites])
  const range = useMemo(() => historyRange(search.period, today), [search.period, today])
  const page = useMemo(
    () => pageFromSearch({ ...search, first: search.first ?? HISTORY_PAGE_SIZE }),
    [search],
  )
  // The list the sites are chosen from: the history's selection without its own dimension.
  const hosts = useQuery(
    userHostsQuery(active.id, userId, {
      ...range,
      ...(names.length > 0 ? { eventNames: names } : {}),
    }),
  )
  // A kansoku without the site list has no host term either, so the selection does not apply.
  const applied = siteListUnsupported(hosts.error) ? [] : sites
  const history = useQuery(
    userEventsQuery(active.id, userId, {
      ...range,
      ...(names.length > 0 ? { eventNames: names } : {}),
      ...(applied.length > 0 ? { hosts: applied } : {}),
      page,
    }),
  )
  const rows = useMemo(
    () => rowsOf(history.data?.edges.map((edge) => edge.node) ?? []),
    [history.data],
  )
  const shown = history.data?.edges.length ?? 0
  const filtered = names.length > 0 || applied.length > 0 || range !== undefined
  const summary = describeHistorySummary({
    shown,
    total: hosts.data ? historyTotal(hosts.data, applied) : null,
    retained: profile.eventCount,
    events: names.length,
    sites: applied.length,
    period: range ? HISTORY_PERIOD_LABELS[search.period as HistoryPeriod] : undefined,
  })
  return (
    <Card data-testid="card-history" className="min-w-0">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle className="text-sm">Event history</CardTitle>
        <div className="flex flex-wrap items-end gap-2">
          <EventFilter selected={names} />
          <SiteFilter selected={sites} hosts={hosts} />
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
            <Table aria-label={`Events of ${name}`} data-testid="history-table">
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
