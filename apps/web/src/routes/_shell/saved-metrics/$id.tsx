import { createFileRoute } from "@tanstack/react-router"

import { DefinitionDetail } from "@/features/definitions/definition-detail"

export const Route = createFileRoute("/_shell/saved-metrics/$id")({ component: Page })

function Page() {
  const { id } = Route.useParams()
  return <DefinitionDetail id={id} />
}
