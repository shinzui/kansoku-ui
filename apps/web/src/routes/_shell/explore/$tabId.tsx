import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"

import { TabWorkspace } from "@/shell/tabs/tab-workspace"

export const Route = createFileRoute("/_shell/explore/$tabId")({
  // A kind's state is validated by its own schema when the tab is read (see `shell/search.ts`).
  validateSearch: z.looseObject({}),
  component: Page,
})

function Page() {
  const { tabId } = Route.useParams()
  const search = Route.useSearch()
  return (
    <>
      <h1 className="sr-only">Explore</h1>
      <TabWorkspace tabId={tabId} search={search} />
    </>
  )
}
