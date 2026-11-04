import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"

import { NewDefinitionPage } from "@/features/definitions/new-definition-page"

export const Route = createFileRoute("/_shell/saved-metrics/new")({
  // TanStack parses a JSON-looking value, so `from` may arrive as an object.
  validateSearch: z.object({
    from: z
      .union([z.string(), z.looseObject({})])
      .optional()
      .transform((value) =>
        value === undefined || typeof value === "string" ? value : JSON.stringify(value),
      ),
  }),
  component: Page,
})

function Page() {
  const { from } = Route.useSearch()
  return <NewDefinitionPage from={from} />
}
