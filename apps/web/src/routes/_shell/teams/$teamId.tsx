import { parseDate } from "@internationalized/date"
import { todayUtc } from "@kansoku-ui/api"
import { createFileRoute, notFound } from "@tanstack/react-router"

import { teamsSearchSchema } from "@/features/teams/search"
import { TeamPage } from "@/features/teams/team-page"
import { meiboStatus } from "@/server/meibo"

export const Route = createFileRoute("/_shell/teams/$teamId")({
  validateSearch: teamsSearchSchema,
  headers: () => ({ "Cache-Control": "private, no-store" }),
  beforeLoad: async () => {
    if (!(await meiboStatus()).enabled) throw notFound()
    return { today: todayUtc().toString() }
  },
  loader: ({ context }) => ({ today: context.today }),
  component: Page,
})

function Page() {
  const { teamId } = Route.useParams()
  const { today } = Route.useLoaderData()
  const search = Route.useSearch()
  return <TeamPage teamId={teamId} today={parseDate(today)} search={search} />
}
