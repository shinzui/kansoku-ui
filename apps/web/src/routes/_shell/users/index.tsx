import { parseDate } from "@internationalized/date"
import { todayUtc } from "@kansoku-ui/api"
import { createFileRoute } from "@tanstack/react-router"

import { usersSearchSchema } from "@/features/users/directory/search"
import { UsersPage } from "@/features/users/directory/users-page"

export const Route = createFileRoute("/_shell/users/")({
  shouldReload: true,
  validateSearch: usersSearchSchema,
  // The output depends on the connection cookie.
  headers: () => ({ "Cache-Control": "private, no-store" }),
  // Computed once per load, so the server's render and the browser's queries share one UTC date.
  beforeLoad: () => ({ today: todayUtc().toString() }),
  loader: {
    staleReloadMode: "blocking",
    handler: ({ context }) => ({ today: context.today }),
  },
  component: Page,
})

function Page() {
  const { today } = Route.useLoaderData()
  const search = Route.useSearch()
  return <UsersPage today={parseDate(today)} search={search} />
}
