import { parseDate } from "@internationalized/date"
import { todayUtc } from "@kansoku-ui/api"
import { createFileRoute } from "@tanstack/react-router"
import { useCallback } from "react"

import { McpPage, type UpdateMcpSearch } from "@/features/mcp/mcp-page"
import { mcpSearch } from "@/features/mcp/search"

export const Route = createFileRoute("/_shell/mcp-analytics")({
  validateSearch: mcpSearch,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  beforeLoad: () => ({ today: todayUtc().toString() }),
  loader: ({ context }) => ({ today: context.today }),
  component: Page,
})

function Page() {
  const { today } = Route.useLoaderData()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const update = useCallback<UpdateMcpSearch>(
    (patch, replace) =>
      void navigate({
        search: (previous) => ({ ...previous, ...patch }),
        replace,
      }),
    [navigate],
  )
  return <McpPage today={parseDate(today)} search={search} update={update} />
}
