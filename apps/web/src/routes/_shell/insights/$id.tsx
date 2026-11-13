import { createFileRoute } from "@tanstack/react-router"

import { OpenInsight } from "@/features/insights/open-insight"

export const Route = createFileRoute("/_shell/insights/$id")({ component: Page })

function Page() {
  const { id } = Route.useParams()
  return <OpenInsight id={id} />
}
