import { createFileRoute } from "@tanstack/react-router"

import { PlaceholderPage } from "@/shell/placeholder-page"

export const Route = createFileRoute("/_shell/events/")({
  component: () => <PlaceholderPage title="Events" />,
})
