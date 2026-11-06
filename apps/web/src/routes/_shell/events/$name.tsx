import { createFileRoute } from "@tanstack/react-router"

import { EventDetail } from "@/features/catalog/event-detail"
import { allDefinitionsQuery, schemaCatalogQuery } from "@/lib/queries"
import { getActiveConnectionId } from "@/server/kansoku"

export const Route = createFileRoute("/_shell/events/$name")({
  loader: async ({ context: { queryClient } }) => {
    const connectionId = await getActiveConnectionId()
    if (connectionId) {
      // Key events are saved metrics; prefetched so their badges are in the server HTML.
      await Promise.all([
        queryClient.prefetchQuery({ ...schemaCatalogQuery(connectionId), retry: false }),
        queryClient.prefetchQuery({ ...allDefinitionsQuery(connectionId), retry: false }),
      ])
    }
  },
  component: Page,
})

function Page() {
  const { name } = Route.useParams()
  return <EventDetail name={name} />
}
