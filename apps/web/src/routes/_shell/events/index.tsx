import { useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { useMemo } from "react"

import { CatalogTable } from "@/features/catalog/catalog-table"
import { catalogRows } from "@/features/catalog/dimensions"
import { useConnection } from "@/lib/connection"
import { schemaCatalogQuery } from "@/lib/queries"
import { getActiveConnectionId } from "@/server/kansoku"

export const Route = createFileRoute("/_shell/events/")({
  loader: async ({ context: { queryClient } }) => {
    const connectionId = await getActiveConnectionId()
    if (connectionId) {
      await queryClient.prefetchQuery({ ...schemaCatalogQuery(connectionId), retry: false })
    }
  },
  component: Page,
})

function Page() {
  const { active } = useConnection()
  const { data } = useSuspenseQuery(schemaCatalogQuery(active.id))
  const rows = useMemo(() => catalogRows(data), [data])
  return (
    <div className="flex flex-col gap-4 p-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold">Events</h1>
        <p className="text-sm text-muted-foreground">
          {rows.length} registered events, catalog version {data.catalogVersion}.
        </p>
      </header>
      <CatalogTable rows={rows} />
    </div>
  )
}
