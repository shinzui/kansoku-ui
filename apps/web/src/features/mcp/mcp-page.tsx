import { type CalendarDate } from "@internationalized/date"
import { type McpBreakdownBy, type McpOverview, type McpSelection, mcpLabel } from "@kansoku-ui/api"
import { MetricChart } from "@kansoku-ui/charts"
import { Button } from "@kansoku-ui/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@kansoku-ui/ui/components/card"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"

import { useConnection } from "@/lib/connection"
import { encodeSheet } from "@/shell/right-sheet"

import { mcpBreakdownQuery, mcpOverviewQuery, mcpSessionsQuery } from "./queries"
import {
  mcpCount,
  mcpLatency,
  McpPager,
  mcpRate,
  McpRequestError,
  McpTable,
  mcpTime,
} from "./report-parts"
import { isMcpPartial, mcpPageArgs, type McpSearch, resolveMcpSelection } from "./search"
import { mcpSheetKind } from "./session-sheet"

export type UpdateMcpSearch = (
  update: Partial<McpSearch> & { sheet?: string },
  replace?: boolean,
) => void
const field = "h-9 rounded-md border bg-background px-2 text-sm"
const directoryReset = {
  sessionsAfter: undefined,
  sessionsBefore: undefined,
  timelineAfter: undefined,
  timelineBefore: undefined,
  sheet: undefined,
}
const toolReset = { tool: undefined, toolServer: undefined }
const dimensions: readonly [McpBreakdownBy, string][] = [
  ["tool", "Tool"],
  ["client", "Client"],
  ["model", "Model"],
  ["intentTag", "Intent"],
  ["outcome", "Outcome"],
  ["errorKind", "Error category"],
  ["server", "Server"],
]

function ReportControls({
  today,
  search,
  update,
  servers,
}: {
  today: CalendarDate
  search: McpSearch
  update: UpdateMcpSearch
  servers: string[]
}) {
  const partial = isMcpPartial(search, today)
  const complete = {
    from: search.from ?? today.subtract({ days: 30 }).toString(),
    to: search.to ?? today.toString(),
  }
  const [from, setFrom] = useState(complete.from)
  const [to, setTo] = useState(complete.to)
  const [server, setServer] = useState(search.server ?? "")
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        update({ from, to, server: server.trim() || undefined, ...toolReset, ...directoryReset })
      }}
    >
      {partial ? (
        <span className="pb-2 text-sm text-muted-foreground">
          UTC {today.toString()} · partial day
        </span>
      ) : (
        <>
          <label className="grid gap-1 text-sm">
            From (UTC)
            <input
              type="date"
              className={field}
              value={from}
              onChange={(event) => setFrom(event.target.value)}
              required
            />
          </label>
          <label className="grid gap-1 text-sm">
            Until (UTC, exclusive)
            <input
              type="date"
              className={field}
              value={to}
              onChange={(event) => setTo(event.target.value)}
              required
            />
          </label>
        </>
      )}
      <label className="grid gap-1 text-sm">
        MCP server
        <input
          list="mcp-server-options"
          className={field}
          type="text"
          placeholder="All servers"
          value={server}
          onChange={(event) => setServer(event.target.value)}
        />
        <datalist id="mcp-server-options">
          {servers.map((key) => (
            <option key={key} value={key} />
          ))}
        </datalist>
      </label>
      <Button type="submit" variant="outline">
        Apply
      </Button>
      <Button
        variant="outline"
        onPress={() =>
          update({
            period: partial ? undefined : "today",
            from: partial ? undefined : today.toString(),
            to: partial ? undefined : today.add({ days: 1 }).toString(),
            server: server.trim() || undefined,
            ...toolReset,
            ...directoryReset,
          })
        }
      >
        {partial ? "Complete UTC days" : "Today so far"}
      </Button>
    </form>
  )
}

function Overview({ data }: { data: McpOverview }) {
  const total = data.totals
  const metrics = [
    ["Calls", mcpCount(total.calls)],
    ["Failed calls", mcpCount(total.failedCalls)],
    ["Failure rate", mcpRate(total.failureRate)],
    ["p50 latency", mcpLatency(total.p50Ms)],
    ["p95 latency", mcpLatency(total.p95Ms)],
    ["Observed sessions", mcpCount(total.observedSessions)],
    ["Identified users", mcpCount(total.identifiedUsers)],
    ["Linked calls", `${mcpCount(total.linkedCalls)} of ${mcpCount(total.calls)}`],
  ]
  return (
    <>
      <dl className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map(([label, value]) => (
          <div
            key={label}
            className="flex flex-col gap-1 bg-card p-4"
            data-testid={`mcp-total-${label!.toLowerCase().replaceAll(" ", "-")}`}
          >
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="text-xl font-medium tabular-nums tracking-tight">{value}</dd>
          </div>
        ))}
      </dl>
      <Card>
        <CardHeader>
          <CardTitle>Calls by UTC day</CardTitle>
        </CardHeader>
        <CardContent>
          <MetricChart
            kind="line"
            height={240}
            grain="day"
            result={{
              metric: "MCP calls",
              points: data.days.flatMap((day) => [
                { bucket: day.day + "T00:00:00Z", group: { result: "Calls" }, value: day.calls },
                {
                  bucket: day.day + "T00:00:00Z",
                  group: { result: "Failed calls" },
                  value: day.failedCalls,
                },
              ]),
            }}
          />
        </CardContent>
      </Card>
    </>
  )
}

function ToolBreakdown({
  id,
  selection,
  search,
  update,
}: {
  id: string
  selection: McpSelection
  search: McpSearch
  update: UpdateMcpSearch
}) {
  const by = search.by && search.by !== "capabilityTag" ? search.by : "tool"
  const tool = search.tool
  const server = tool ? (search.toolServer ?? selection.server) : selection.server
  const query = useQuery(mcpBreakdownQuery(id, { ...selection, server, by, tool }))
  const [toolInput, setToolInput] = useState(tool ?? "")
  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>Tool quality</CardTitle>
        <label className="flex items-center gap-2 text-sm">
          Group by
          <select
            className={field}
            value={by}
            onChange={(event) =>
              update({
                by: event.target.value as McpBreakdownBy,
                ...toolReset,
              })
            }
          >
            {dimensions.map(([value, title]) => (
              <option key={value} value={value}>
                {title}
              </option>
            ))}
          </select>
        </label>
      </CardHeader>
      <CardContent className="space-y-3">
        {
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              const value = toolInput.trim()
              if (!value || mcpLabel.safeParse(value).success)
                update({ tool: value || undefined, toolServer: undefined })
            }}
          >
            <label className="grid gap-1 text-sm">
              Exact tool
              <input
                className={field}
                value={toolInput}
                onChange={(event) => setToolInput(event.target.value)}
                placeholder="All tools"
              />
            </label>
            <Button size="sm" type="submit" variant="outline">
              {by === "errorKind" ? "Filter failures" : "Filter tools"}
            </Button>
            {tool ? (
              <p className="pb-2 text-sm text-muted-foreground">
                {by === "errorKind" ? "Failures for" : "Showing"} {server ? `${server} / ` : ""}
                {tool}
              </p>
            ) : null}
          </form>
        }
        {query.isPending ? <p role="status">Loading breakdown…</p> : null}
        {query.error ? (
          <McpRequestError error={query.error} retry={() => void query.refetch()} />
        ) : null}
        {query.data && query.data.groups.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No matching {by === "errorKind" ? "failed calls" : "calls"}.
          </p>
        ) : null}
        {query.data && query.data.groups.length > 0 ? (
          <McpTable
            label="MCP tool quality"
            headings={[
              dimensions.find(([name]) => name === by)?.[1] ?? "Group",
              ...(by === "tool" ? ["Server"] : []),
              ...(by === "errorKind" ? ["Failed calls"] : ["Calls", "Failed", "Failure rate"]),
              "p50",
              "p95",
            ]}
          >
            {query.data.groups.map((group) => (
              <tr key={JSON.stringify([group.label, group.server])}>
                <td>{group.label ?? "Unreported"}</td>
                {by === "tool" ? <td>{group.server}</td> : null}
                <td>{mcpCount(group.count)}</td>
                {by !== "errorKind" ? (
                  <>
                    <td>
                      {by === "tool" && group.failedCalls && group.label ? (
                        <Button
                          variant="link"
                          className="h-auto p-0"
                          aria-label={`Inspect failures for ${group.label} on ${group.server}`}
                          onPress={() =>
                            update({
                              by: "errorKind",
                              tool: group.label ?? undefined,
                              toolServer: group.server,
                            })
                          }
                        >
                          {mcpCount(group.failedCalls)}
                        </Button>
                      ) : (
                        mcpCount(group.failedCalls ?? 0)
                      )}
                    </td>
                    <td>{mcpRate(group.failureRate)}</td>
                  </>
                ) : null}
                <td>{mcpLatency(group.p50Ms)}</td>
                <td>{mcpLatency(group.p95Ms)}</td>
              </tr>
            ))}
          </McpTable>
        ) : null}
      </CardContent>
    </Card>
  )
}

function Signals({
  id,
  selection,
  totals,
}: {
  id: string
  selection: McpSelection
  totals: McpOverview["totals"]
}) {
  const query = useQuery(mcpBreakdownQuery(id, { ...selection, by: "capabilityTag" }))
  return (
    <Card>
      <CardHeader>
        <CardTitle>Discovery and reported gaps</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              ["Initializations", totals.initializations],
              ["Tool list responses", totals.listResponses],
              ["Unknown tool requests", totals.unknownToolRequests],
              ["Reported capability gaps", totals.missingCapabilities],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">{mcpCount(value)}</dd>
            </div>
          ))}
        </dl>
        {query.error ? (
          <McpRequestError error={query.error} retry={() => void query.refetch()} />
        ) : null}
        {query.data && query.data.groups.length > 0 ? (
          <McpTable
            label="Reported capability categories"
            headings={["Capability category", "Reports"]}
          >
            {query.data.groups.map((group) => (
              <tr key={group.label ?? ""}>
                <td>{group.label ?? "Unreported"}</td>
                <td>{mcpCount(group.count)}</td>
              </tr>
            ))}
          </McpTable>
        ) : null}
      </CardContent>
    </Card>
  )
}

function Sessions({
  id,
  selection,
  search,
  update,
}: {
  id: string
  selection: McpSelection
  search: McpSearch
  update: UpdateMcpSearch
}) {
  const query = useQuery(
    mcpSessionsQuery(id, selection, mcpPageArgs(search.sessionsAfter, search.sessionsBefore)),
  )
  return (
    <Card>
      <CardHeader>
        <CardTitle>Observed sessions</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {query.isPending ? <p role="status">Loading sessions…</p> : null}
        {query.error ? (
          <McpRequestError
            error={query.error}
            retry={() => void query.refetch()}
            restart={() => update({ sessionsAfter: undefined, sessionsBefore: undefined })}
          />
        ) : null}
        {query.data && query.data.edges.length === 0 ? (
          <p className="text-sm text-muted-foreground">No linked sessions in this UTC range.</p>
        ) : null}
        {query.data && query.data.edges.length > 0 ? (
          <>
            <McpTable
              label="MCP sessions"
              headings={[
                "Session",
                "Server",
                "First seen (UTC)",
                "Last seen (UTC)",
                "Calls",
                "Failed",
              ]}
            >
              {query.data.edges.map(({ node }) => (
                <tr key={JSON.stringify([node.server, node.sessionId])}>
                  <td>
                    <Button
                      variant="link"
                      className="h-auto p-0 font-mono"
                      aria-label={`Open session ${node.sessionId} on ${node.server}`}
                      onPress={() =>
                        update({
                          timelineAfter: undefined,
                          timelineBefore: undefined,
                          sheet: encodeSheet({
                            kind: mcpSheetKind,
                            ref: JSON.stringify({
                              connectionId: id,
                              from: selection.from,
                              to: selection.to,
                              server: node.server,
                              sessionId: node.sessionId,
                            }),
                          }),
                        })
                      }
                    >
                      {node.sessionId.slice(0, 8)}…{node.sessionId.slice(-4)}
                    </Button>
                  </td>
                  <td>{node.server}</td>
                  <td>{mcpTime(node.firstObservedAt)}</td>
                  <td>{mcpTime(node.lastObservedAt)}</td>
                  <td>{mcpCount(node.calls)}</td>
                  <td>{mcpCount(node.failedCalls)}</td>
                </tr>
              ))}
            </McpTable>
            <McpPager
              label="Session pages"
              info={query.data.pageInfo}
              go={(direction, cursor) =>
                update({
                  sessionsAfter: direction === "after" ? cursor : undefined,
                  sessionsBefore: direction === "before" ? cursor : undefined,
                  timelineAfter: undefined,
                  timelineBefore: undefined,
                  sheet: undefined,
                })
              }
            />
          </>
        ) : null}
      </CardContent>
    </Card>
  )
}

function Report({
  id,
  selection,
  search,
  update,
}: {
  id: string
  selection: McpSelection
  search: McpSearch
  update: UpdateMcpSearch
}) {
  const overview = useQuery(mcpOverviewQuery(id, selection))
  if (overview.isPending) return <p role="status">Loading MCP analytics…</p>
  if (overview.error)
    return <McpRequestError error={overview.error} retry={() => void overview.refetch()} />
  const data = overview.data
  return (
    <>
      <Overview data={data} />
      {data.totals.calls === 0 ? (
        <aside className="rounded-md border p-4 text-sm">
          <h2 className="font-medium">No completed calls in this UTC range</h2>
          <p className="mt-1 text-muted-foreground">
            Choose a server or range with activity, or instrument a server using the{" "}
            <a className="underline" href="mori://shinzui/kansoku-ts/packages/kansoku-mcp">
              Kansoku MCP package
            </a>
            .
          </p>
        </aside>
      ) : null}
      <ToolBreakdown
        key={JSON.stringify([id, selection, search.tool, search.toolServer])}
        id={id}
        selection={selection}
        search={search}
        update={update}
      />
      <Signals id={id} selection={selection} totals={data.totals} />
      <Sessions id={id} selection={selection} search={search} update={update} />
    </>
  )
}

export function McpPage({
  today,
  search,
  update,
}: {
  today: CalendarDate
  search: McpSearch
  update: UpdateMcpSearch
}) {
  const { active } = useConnection()
  const client = useQueryClient()
  const previous = useRef(active.id)
  const current = search
  useEffect(() => {
    if (previous.current === active.id) return
    previous.current = active.id
    update({ server: undefined, ...directoryReset, ...toolReset }, true)
  }, [active.id, update])
  const selection = resolveMcpSelection(current, today)
  const rawServerSelection = resolveMcpSelection({ ...current, server: undefined }, today)
  const serverQuery = useQuery({
    ...mcpBreakdownQuery(active.id, {
      ...(rawServerSelection ?? { from: "1970-01-01", to: "1970-01-02" }),
      by: "server",
    }),
    enabled: rawServerSelection !== undefined,
  })
  const servers =
    serverQuery.data?.groups.flatMap((group) => (group.label === null ? [] : [group.label])) ?? []
  return (
    <section className="mx-auto flex max-w-7xl flex-col gap-5 p-4 md:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">MCP Analytics</h1>
          <p className="text-sm text-muted-foreground">{active.name}</p>
        </div>
        <Button
          variant="outline"
          onPress={() => void client.invalidateQueries({ queryKey: ["mcp", active.id] })}
        >
          Refresh
        </Button>
      </header>
      <ReportControls
        key={JSON.stringify([active.id, current.period, current.from, current.to, current.server])}
        today={today}
        search={current}
        update={update}
        servers={servers}
      />
      {selection ? (
        <Report id={active.id} selection={selection} search={current} update={update} />
      ) : (
        <p role="alert" className="rounded-md border p-4 text-sm">
          Choose 1–366 complete UTC days and a valid server label, or select Today so far for the
          current partial day.
        </p>
      )}
    </section>
  )
}
