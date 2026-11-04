import { createFileRoute } from "@tanstack/react-router"

import { CohortsPage } from "@/features/cohorts/cohorts-page"
import { relaySearchSchema } from "@/lib/relay"

export const Route = createFileRoute("/_shell/cohorts/")({
  validateSearch: relaySearchSchema,
  component: Page,
})

function Page() {
  const search = Route.useSearch()
  return <CohortsPage search={search} />
}
