import { createFileRoute } from "@tanstack/react-router"

import { PlaceholderPage } from "@/shell/placeholder-page"

export const Route = createFileRoute("/_shell/cohorts/$id")({ component: Page })

function Page() {
  const { id } = Route.useParams()
  return (
    <PlaceholderPage title="Cohort">
      <p className="text-sm" data-testid="route-param">
        {id}
      </p>
    </PlaceholderPage>
  )
}
