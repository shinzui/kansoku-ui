import { createFileRoute } from "@tanstack/react-router"
import { z } from "zod"

import { PlaceholderPage } from "@/shell/placeholder-page"

export const Route = createFileRoute("/_shell/saved-metrics/new")({
  validateSearch: z.object({ from: z.string().optional() }),
  component: () => <PlaceholderPage title="New metric" />,
})
