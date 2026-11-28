import { KansokuError, type PageInfo } from "@kansoku-ui/api"
import { Button } from "@kansoku-ui/ui/components/button"
import type { ReactNode } from "react"

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })
const fraction = new Intl.NumberFormat(undefined, { style: "percent", maximumFractionDigits: 1 })
const instant = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "UTC",
})
export const mcpCount = (n: number) => number.format(n)
export const mcpRate = (n?: number | null) => (n == null ? "Unavailable" : fraction.format(n))
export const mcpLatency = (n?: number | null) =>
  n == null ? "Unavailable" : number.format(n) + " ms"
export const mcpTime = (s: string) => instant.format(new Date(s))

export function McpRequestError({
  error,
  retry,
  restart,
}: {
  error: unknown
  retry: () => void
  restart?: () => void
}) {
  const status = error instanceof KansokuError ? error.status : 0
  const code = error instanceof KansokuError ? error.code : ""
  const limit = code === "mcp_breakdown_too_large"
  const cursor = code === "invalid_cursor" && restart !== undefined
  const missing = code === "mcp_session_not_found"
  const credentials = status === 401 || status === 403 || code === "unknown_connection"
  const unsupported = (status === 404 || status === 405) && !missing
  let message = "MCP analytics is unavailable. Retry in a moment."
  if (limit)
    message =
      "This breakdown has more than 1,000 groups. Shorten the range or select a specific server or tool."
  else if (cursor) message = "This page no longer matches the selection. Return to the first page."
  else if (missing) message = "This session is unavailable in the selected UTC range."
  else if (credentials) message = "Check the service token for this connection in Settings."
  else if (unsupported)
    message =
      "This Kansoku connection does not support MCP Analytics. Update the backend to enable these reports."
  else if (status === 400) message = "Check the UTC dates, server, and tool selection."
  return (
    <div role="alert" className="space-y-2 rounded-md border bg-muted/30 p-4 text-sm">
      <p>{message}</p>
      {cursor ? (
        <Button size="sm" variant="outline" onPress={restart}>
          First page
        </Button>
      ) : null}
      {!limit && !cursor && !missing && !credentials && !unsupported && status !== 400 ? (
        <Button size="sm" variant="outline" onPress={retry}>
          Retry
        </Button>
      ) : null}
    </div>
  )
}

export function McpPager({
  label,
  info,
  go,
}: {
  label: string
  info: PageInfo
  go: (direction: "after" | "before", cursor: string) => void
}) {
  if (!info.hasNextPage && !info.hasPreviousPage) return null
  return (
    <nav className="flex gap-2" aria-label={label}>
      <Button
        size="sm"
        variant="outline"
        isDisabled={!info.hasPreviousPage || !info.startCursor}
        onPress={() => info.startCursor && go("before", info.startCursor)}
      >
        Previous
      </Button>
      <Button
        size="sm"
        variant="outline"
        isDisabled={!info.hasNextPage || !info.endCursor}
        onPress={() => info.endCursor && go("after", info.endCursor)}
      >
        Next
      </Button>
    </nav>
  )
}

export function McpTable({
  label,
  headings,
  children,
}: {
  label: string
  headings: string[]
  children: ReactNode
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-left text-sm tabular-nums">
        <caption className="sr-only">{label}</caption>
        <thead className="border-b text-xs text-muted-foreground">
          <tr>
            {headings.map((heading) => (
              <th key={heading} scope="col" className="p-2 font-medium">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-b [&>tr:last-child]:border-b-0 [&_td]:p-2">
          {children}
        </tbody>
      </table>
    </div>
  )
}
