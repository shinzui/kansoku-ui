import { createFileRoute } from "@tanstack/react-router"

import { PlaceholderPage } from "@/shell/placeholder-page"

export const Route = createFileRoute("/_shell/saved-metrics/")({
  component: () => <PlaceholderPage title="Saved metrics" />,
})
