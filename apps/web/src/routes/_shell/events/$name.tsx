import { createFileRoute } from "@tanstack/react-router"

import { PlaceholderPage } from "@/shell/placeholder-page"

export const Route = createFileRoute("/_shell/events/$name")({ component: Page })

function Page() {
  const { name } = Route.useParams()
  return (
    <PlaceholderPage title="Event">
      <p className="text-sm" data-testid="route-param">
        {name}
      </p>
    </PlaceholderPage>
  )
}
