import { createFileRoute } from "@tanstack/react-router"

/** For an orchestrator's probe: no HTML, no connection to kansoku. */
export const Route = createFileRoute("/healthz")({
  server: {
    handlers: {
      GET: () => Response.json({ status: "ok" }),
    },
  },
})
