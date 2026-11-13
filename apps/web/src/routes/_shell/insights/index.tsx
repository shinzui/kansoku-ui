import { createFileRoute, Link } from "@tanstack/react-router"

import { links } from "@/lib/links"

export const Route = createFileRoute("/_shell/insights/")({ component: Page })

/** Placeholder until the library page lands (docs/plans/34-build-the-insights-library-page.md). */
function Page() {
  return (
    <div className="flex flex-col gap-2 p-4">
      <h1 className="text-lg font-semibold">Insights</h1>
      <Link {...links.explore()} className="text-sm underline underline-offset-2">
        Open the Explorer
      </Link>
    </div>
  )
}
