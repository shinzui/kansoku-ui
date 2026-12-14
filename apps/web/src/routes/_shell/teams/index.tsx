import { parseDate } from "@internationalized/date"
import { todayUtc } from "@kansoku-ui/api"
import { createFileRoute, notFound } from "@tanstack/react-router"

import { teamsSearchSchema } from "@/features/teams/search"
import { TeamsPage } from "@/features/teams/teams-page"
import { meiboStatus } from "@/server/meibo"

export const Route = createFileRoute("/_shell/teams/")({
  validateSearch: teamsSearchSchema,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  // Teams exist only with a Meibo directory (ADR-17): without one the page is not found, even
  // when someone types its URL.
  beforeLoad: async () => {
    if (!(await meiboStatus()).enabled) throw notFound()
    return { today: todayUtc().toString() }
  },
  loader: ({ context }) => ({ today: context.today }),
  component: Page,
})

function Page() {
  const { today } = Route.useLoaderData()
  const search = Route.useSearch()
  return <TeamsPage today={parseDate(today)} search={search} />
}
