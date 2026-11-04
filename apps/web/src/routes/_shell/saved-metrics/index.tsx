import { createFileRoute } from "@tanstack/react-router"

import { DefinitionsPage } from "@/features/definitions/definitions-page"
import { relaySearchSchema } from "@/lib/relay"

export const Route = createFileRoute("/_shell/saved-metrics/")({
  validateSearch: relaySearchSchema,
  component: Page,
})

function Page() {
  const search = Route.useSearch()
  return <DefinitionsPage search={search} />
}
