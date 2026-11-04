import { createFileRoute } from "@tanstack/react-router"

import { PlaceholderPage } from "@/shell/placeholder-page"

export const Route = createFileRoute("/_shell/saved-metrics/$id")({ component: Page })

function Page() {
  const { id } = Route.useParams()
  return (
    <PlaceholderPage title="Saved metric">
      <p className="text-sm" data-testid="route-param">
        {id}
      </p>
    </PlaceholderPage>
  )
}
