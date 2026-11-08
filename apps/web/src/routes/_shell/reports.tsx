import { parseDate } from "@internationalized/date"
import { todayUtc } from "@kansoku-ui/api"
import { createFileRoute, Outlet } from "@tanstack/react-router"

import { ReportsLayout } from "@/features/reports/reports-layout"
import { reportSearchSchema } from "@/features/reports/search"

export const Route = createFileRoute("/_shell/reports")({
  shouldReload: true,
  validateSearch: reportSearchSchema,
  // The output depends on the connection cookie.
  headers: () => ({ "Cache-Control": "private, no-store" }),
  // Computed once per load and handed to the tabs' loaders and to the page, so the server's
  // prefetch and the browser's queries have identical keys.
  beforeLoad: () => ({ today: todayUtc().toString() }),
  loader: {
    // Publish the new UTC date with navigation, before children render against it.
    staleReloadMode: "blocking",
    handler: ({ context }) => ({ today: context.today }),
  },
  component: Layout,
})

function Layout() {
  const { today } = Route.useLoaderData()
  const search = Route.useSearch()
  return (
    <ReportsLayout today={parseDate(today)} search={search}>
      <Outlet />
    </ReportsLayout>
  )
}
