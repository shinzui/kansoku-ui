import { parseDate } from "@internationalized/date"
import { todayUtc } from "@kansoku-ui/api"
import { createFileRoute } from "@tanstack/react-router"

import { UserProfilePage } from "@/features/users/profile/profile-page"
import { profileSearchSchema } from "@/features/users/profile/search"

export const Route = createFileRoute("/_shell/users/$userId")({
  validateSearch: profileSearchSchema,
  // A person's page depends on the connection cookie and is never cached by a proxy.
  headers: () => ({ "Cache-Control": "private, no-store" }),
  beforeLoad: () => ({ today: todayUtc().toString() }),
  loader: ({ context }) => ({ today: context.today }),
  component: Page,
})

function Page() {
  const { userId } = Route.useParams()
  const { today } = Route.useLoaderData()
  const search = Route.useSearch()
  return <UserProfilePage userId={userId} search={search} today={parseDate(today)} />
}
