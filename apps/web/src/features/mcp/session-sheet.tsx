import { type McpObservation, mcpSessionSelection } from "@kansoku-ui/api"
import { SheetDescription, SheetHeader, SheetTitle } from "@kansoku-ui/ui/components/sheet"
import { useQuery } from "@tanstack/react-query"
import { useNavigate, useSearch } from "@tanstack/react-router"
import { z } from "zod"

import { useConnection } from "@/lib/connection"
import { registerSheet, type SheetProps } from "@/shell/right-sheet"

import { mcpEventsQuery } from "./queries"
import { mcpLatency, McpPager, McpRequestError, mcpTime } from "./report-parts"
import { mcpPageArgs, mcpSearch } from "./search"

export const mcpSheetKind = "mcp-session"
const scopeSchema = mcpSessionSelection.extend({ connectionId: z.string(), sessionId: z.guid() })
type SessionScope = z.infer<typeof scopeSchema>

function readScope(entityRef: string): SessionScope | undefined {
  try {
    return scopeSchema.safeParse(JSON.parse(entityRef)).data
  } catch {
    return
  }
}

const eventNames = {
  mcp_tool_call: "Tool call",
  mcp_initialize: "Initialized",
  mcp_tools_list: "Tool list response",
  mcp_unknown_tool: "Unknown tool requested",
  mcp_missing_capability: "Capability gap reported",
} satisfies Record<McpObservation["eventName"], string>

const outcomes = {
  success: "Success",
  tool_error: "Tool error",
  protocol_error: "Protocol error",
  cancelled: "Cancelled",
}

function Observation({ node }: { node: McpObservation }) {
  const details = [
    ["Client", [node.clientName, node.clientVersion].filter(Boolean).join(" ")],
    ["Model", node.model],
    ["Intent", node.intentTag],
    ["Capability", node.capabilityTag],
    ["Server version", node.serverVersion],
    ["Protocol", node.protocolVersion],
    ["Tools", node.toolCount],
  ].filter(([, value]) => value !== undefined && value !== "")
  return (
    <li className="space-y-1 border-b py-3 last:border-b-0">
      <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
        <span>{node.toolName ?? eventNames[node.eventName]}</span>
        {node.outcome ? (
          <span
            className={node.outcome === "success" ? "text-muted-foreground" : "text-destructive"}
          >
            {outcomes[node.outcome]}
          </span>
        ) : null}
      </p>
      <p className="text-xs text-muted-foreground">
        <time dateTime={node.occurredAt}>{mcpTime(node.occurredAt)} UTC</time>
        {node.durationMs === undefined ? null : <span> · {mcpLatency(node.durationMs)}</span>}
        {node.errorKind ? <span> · {node.errorKind}</span> : null}
      </p>
      {details.length > 0 ? (
        <dl className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="inline">{label} </dt>
              <dd className="inline font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </li>
  )
}

function Timeline({ scope }: { scope: SessionScope }) {
  const { connectionId, sessionId, from, to, server } = scope
  const search = useSearch({ strict: false, select: (value) => mcpSearch.parse(value) })
  const navigate = useNavigate()
  const selectPage = (direction?: "after" | "before", cursor?: string) =>
    void navigate({
      to: ".",
      search: (previous: Record<string, unknown>) => ({
        ...previous,
        timelineAfter: direction === "after" ? cursor : undefined,
        timelineBefore: direction === "before" ? cursor : undefined,
      }),
    } as never)
  const query = useQuery(
    mcpEventsQuery(
      connectionId,
      sessionId,
      { from, to, server },
      mcpPageArgs(search.timelineAfter, search.timelineBefore),
    ),
  )
  return (
    <div className="space-y-3 px-4 pb-4">
      <p className="break-all font-mono text-xs text-muted-foreground">{sessionId}</p>
      {query.isPending ? <p role="status">Loading session activity…</p> : null}
      {query.error ? (
        <McpRequestError
          error={query.error}
          retry={() => void query.refetch()}
          restart={() => selectPage()}
        />
      ) : null}
      {query.data ? (
        <>
          <ol aria-label="Session activity">
            {query.data.edges.map(({ node }) => (
              <Observation node={node} key={node.eventId} />
            ))}
          </ol>
          {query.data.edges.length === 0 ? (
            <p className="text-sm text-muted-foreground">No observations on this page.</p>
          ) : null}
          <McpPager label="Timeline pages" info={query.data.pageInfo} go={selectPage} />
        </>
      ) : null}
    </div>
  )
}

function McpSessionSheet({ entityRef }: SheetProps) {
  const { active } = useConnection()
  const scope = readScope(entityRef)
  const selected = scope?.connectionId === active.id ? scope : undefined
  return (
    <>
      <SheetHeader>
        <SheetTitle>MCP session</SheetTitle>
        <SheetDescription>
          {selected
            ? `${selected.server} · activity from ${selected.from} until ${selected.to} UTC`
            : "Select a session in the active connection."}
        </SheetDescription>
      </SheetHeader>
      {selected ? <Timeline key={entityRef} scope={selected} /> : null}
    </>
  )
}

registerSheet(mcpSheetKind, McpSessionSheet)
