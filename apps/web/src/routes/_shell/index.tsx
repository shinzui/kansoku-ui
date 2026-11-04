import { createFileRoute } from "@tanstack/react-router"

import { PlaceholderPage } from "@/shell/placeholder-page"

export const Route = createFileRoute("/_shell/")({
  component: () => <PlaceholderPage title="Overview" />,
})
