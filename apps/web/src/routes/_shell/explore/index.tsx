import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"

import { ExploreIndex } from "@/shell/tabs/tab-workspace"

export const Route = createFileRoute("/_shell/explore/")({
  validateSearch: z.object({ empty: z.boolean().optional() }),
  component: Page,
})

function Page() {
  const { empty } = Route.useSearch()
  return (
    <>
      <h1 className="sr-only">Explore</h1>
      <ExploreIndex empty={empty === true} />
    </>
  )
}
