import { createFileRoute, retainSearchParams } from "@tanstack/react-router"

import { readLayoutCookies } from "@/server/layout"
import { AppShell } from "@/shell/app-shell"
import { shellSearchSchema } from "@/shell/search"

export const Route = createFileRoute("/_shell")({
  validateSearch: shellSearchSchema,
  search: { middlewares: [retainSearchParams(["sheet"])] },
  loader: async () => ({ layout: await readLayoutCookies() }),
  // Layout cookies only change in this browser, which already holds the newer values.
  staleTime: Number.POSITIVE_INFINITY,
  component: ShellRoute,
})

function ShellRoute() {
  const { layout } = Route.useLoaderData()
  return <AppShell layout={layout} />
}
